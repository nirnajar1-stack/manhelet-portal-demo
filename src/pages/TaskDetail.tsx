import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { CheckCircle2, Lock } from 'lucide-react'
import { ChannelSelect } from '@/components/tasks/ChannelSelect'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Panel } from '@/components/ui/card'
import { Textarea } from '@/components/ui/input'
import { Columns, Due, Holder, PageHeader, PhoneLink, Proposal, ProposalAction, Reasons, RehabLinks, Section, StatusBadge, SubjectLinks, Pending } from '@/components/work/WorkUi'
import { getMember, getUnit, getUser, priorityLabel, statusLabel } from '@/data/mock'
import {
  CLOSE_DOCUMENTATION_MIN_CHARS,
  applyChatterViewFilter,
  canCloseTask,
  canPostInternalChatter,
  canViewInternalChatter,
  canViewTask,
} from '@/lib/access'
import { isOverdue, isTerminalTask, isWaitingOnUser } from '@/lib/task-queue'
import { formatDateHe, formatRelativeHe, cn } from '@/lib/utils'
import { goalSummary, goalsFor, sharedAudience, timeOf } from '@/lib/work-view'
import { useApp } from '@/state/AppContext'
import type { ChatterMessage, ChatterVisibility, Task } from '@/types'

const viewTabs: { id: 'all' | ChatterVisibility; label: string }[] = [
  { id: 'all', label: 'הכול' },
  { id: 'shared', label: 'משותפות' },
  { id: 'internal', label: 'פנימיות' },
]

export function TaskDetail() {
  const { taskId } = useParams()
  const { hash } = useLocation()
  const { getTask, loadChatter, addChatter, toggleNeedsAttention, closeTask, currentUser, markRepliesSeen } = useApp()
  const [task, setTask] = useState<Task | null>(null)
  const [messages, setMessages] = useState<ChatterMessage[]>([])
  const [body, setBody] = useState('')
  const [visibility, setVisibility] = useState<ChatterVisibility>('shared')
  const [chatterFilter, setChatterFilter] = useState<'all' | ChatterVisibility>('all')
  const [closeOpen, setCloseOpen] = useState(false)
  const [closeDoc, setCloseDoc] = useState('')
  const [closeVisibility, setCloseVisibility] = useState<ChatterVisibility>('shared')
  const [closeError, setCloseError] = useState<string | null>(null)
  const [forbidden, setForbidden] = useState(false)
  const [outcome, setOutcome] = useState<string | null>(null)
  const replyRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (!taskId) return
    void (async () => {
      const t = await getTask(taskId)
      setOutcome(null)
      if (!t || !canViewTask(currentUser, t)) {
        setTask(null)
        setForbidden(true)
        setMessages([])
        return
      }
      setForbidden(false)
      setMessages(await loadChatter(t.id))
      setTask(t)
      markRepliesSeen(t.id)
    })()
  }, [taskId, getTask, loadChatter, currentUser, markRepliesSeen])

  const loadedId = task?.id
  useEffect(() => {
    if (loadedId && hash === '#task-reply') replyRef.current?.focus({ preventScroll: false })
  }, [loadedId, hash])

  const canSeeInternal = canViewInternalChatter(currentUser)
  const isMatam = currentUser.role === 'matam'
  const home = isMatam ? '/' : '/molecule'

  if (forbidden) {
    return (
      <Panel>
        <p className="text-[14px] text-slate-gray">המשימה לא נמצאה או שאינה משויכת אליך.</p>
        <Link to="/tasks" className="mt-3 inline-flex text-signal-blue hover:underline">
          חזרה למשימות
        </Link>
      </Panel>
    )
  }
  if (!task) return <p className="text-[14px] text-slate-gray">טוען משימה…</p>

  const terminal = isTerminalTask(task)
  const unit = getUnit(task.unitId)
  const member = getMember(task.unitId, task.memberId)
  const owner = getUser(task.ownerId)
  const creator = getUser(task.creatorId)
  const team = [...new Set([...task.participantIds, ...task.waitingOnIds])].filter((id) => id !== task.ownerId)
  const sorted = [...messages].sort((a, b) => timeOf(a.createdAt) - timeOf(b.createdAt))
  const answeredByMe = isWaitingOnUser(task, currentUser.id) && sorted.at(-1)?.authorId === currentUser.id
  const visibleMessages = applyChatterViewFilter(sorted, chatterFilter)
  const hasInternal = messages.some((m) => m.visibility === 'internal')
  const audience = sharedAudience(task, currentUser)
  const goals = member ? goalsFor(member.id, currentUser).filter((g) => g.mgmtStatus === 'active').map((g) => goalSummary(g, currentUser)) : []

  async function reload(id: string) {
    setMessages(await loadChatter(id))
    setTask((await getTask(id)) ?? null)
  }

  async function onReply() {
    if (!body.trim() || !task) return
    await addChatter(task.id, body.trim(), visibility)
    setBody('')
    setChatterFilter('all')
    await reload(task.id)
    if (visibility === 'internal') setOutcome('ההערה הפנימית נשמרה. היא גלויה למת״מים בלבד.')
    else if (isMatam) setOutcome('התגובה פורסמה. המשימה נשארת פתוחה עד לסגירתה.')
    else if (isWaitingOnUser(task, currentUser.id))
      setOutcome(`התגובה נשלחה. המשימה עברה לרשימה «השבתי, והמשימה עדיין פתוחה» עד להמשך הטיפול של ${owner?.name ?? 'המת״ם'}`)
    else setOutcome('התגובה נשלחה וגלויה למשתתפים במשימה.')
  }

  async function onToggleAttention() {
    if (!task) return
    await toggleNeedsAttention(task.id, !task.needsAttention)
    await reload(task.id)
  }

  async function onConfirmClose() {
    if (!task) return
    if (closeDoc.trim().length < CLOSE_DOCUMENTATION_MIN_CHARS) {
      setCloseError(`נדרש תיעוד של לפחות ${CLOSE_DOCUMENTATION_MIN_CHARS} תווים`)
      return
    }
    setCloseError(null)
    if (await closeTask(task.id, closeDoc, closeVisibility)) {
      setCloseOpen(false)
      setCloseDoc('')
      await reload(task.id)
      setOutcome('המשימה נסגרה והוסרה מרשימות העבודה.')
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        crumbs={[{ label: isMatam ? 'משימות' : 'המשימות שלי', to: '/tasks' }, { label: task.number }]}
        title={task.title}
        badges={
          <>
            {(isMatam || terminal) && <StatusBadge task={task} />}
            <Reasons task={task} showFlag />
          </>
        }
        lede={
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            <SubjectLinks task={task} />
            {!terminal && (isMatam || !answeredByMe) && <Holder task={task} />}
            {!isMatam && answeredByMe && <span className="font-semibold text-success">השבתי · בהמשך טיפול של המת״ם</span>}
            {!terminal && <Due task={task} prefix />}
          </div>
        }
        actions={
          isMatam && !terminal ? (
            <>
              <Button variant="outline" onClick={() => void onToggleAttention()} aria-pressed={task.needsAttention}>
                {task.needsAttention ? 'הסרת סימון «דורש טיפול»' : 'סימון «דורש טיפול»'}
              </Button>
              {canCloseTask(currentUser) && (
                <Button variant="dark" onClick={() => setCloseOpen(true)}>
                  סגירת משימה
                </Button>
              )}
            </>
          ) : undefined
        }
      />

      {closeOpen && !terminal && (
        <Panel className="space-y-3">
          <h2 className="text-[16px] font-semibold">סגירת משימה</h2>
          <p className="text-[13px] text-slate-gray">לפני הסגירה יש לתעד את סיכום הטיפול, לפחות {CLOSE_DOCUMENTATION_MIN_CHARS} תווים.</p>
          <ChannelSelect value={closeVisibility} onChange={setCloseVisibility} allowInternal={canPostInternalChatter(currentUser)} label="ערוץ תיעוד הסגירה" audience={audience} />
          <Textarea
            autoFocus
            value={closeDoc}
            onChange={(e) => {
              setCloseDoc(e.target.value)
              setCloseError(null)
            }}
            placeholder="מה נעשה ומדוע אפשר לסגור את המשימה?"
            aria-label="תיעוד סגירה"
          />
          <p className="text-[12px] text-slate-gray">
            {closeDoc.trim().length < CLOSE_DOCUMENTATION_MIN_CHARS
              ? `חסרים עוד ${CLOSE_DOCUMENTATION_MIN_CHARS - closeDoc.trim().length} תווים`
              : 'התיעוד מספיק לסגירה'}
          </p>
          {closeError && <p className="text-[13px] text-danger" role="alert">{closeError}</p>}
          <div className="flex gap-2">
            <Button onClick={() => void onConfirmClose()}>אישור סגירה</Button>
            <Button variant="outline" onClick={() => { setCloseOpen(false); setCloseError(null) }}>ביטול</Button>
          </div>
        </Panel>
      )}

      <Columns
        main={
          <>
            <Section title={isMatam ? 'תיאור המשימה' : `הבקשה של ${creator?.name ?? 'המת״ם'}`} padded>
              <p className="text-[15px] leading-relaxed">{task.description}</p>
              {task.activityAffiliation === 'rehab' && task.rehabPrimaryStageId && (
                <div className="mt-3 border-t border-hairline pt-3">
                  <RehabLinks primary={task.rehabPrimaryStageId} secondary={task.rehabSecondaryStageIds} />
                </div>
              )}
            </Section>

            <Section
              title="שיחה"
              count={messages.length}
              padded
              action={
                canSeeInternal && hasInternal ? (
                  <div className="flex gap-0.5" role="group" aria-label="סינון הודעות">
                    {viewTabs.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setChatterFilter(f.id)}
                        aria-pressed={chatterFilter === f.id}
                        className={cn('min-h-8 rounded-md px-2 text-[12px] font-medium', chatterFilter === f.id ? 'bg-dusk-blue text-ink-navy' : 'text-slate-gray hover:bg-soft-cyan')}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                ) : undefined
              }
            >
              <ol className="space-y-3">
                {visibleMessages.map((m) => {
                  const author = getUser(m.authorId)
                  const mine = m.authorId === currentUser.id
                  return (
                    <li
                      key={m.id}
                      className={cn(
                        'rounded-lg p-3',
                        m.visibility === 'internal' ? 'border border-gold bg-warning-bg' : mine ? 'bg-soft-cyan' : 'border border-hairline bg-paper',
                      )}
                    >
                      <div className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]">
                        <span className="font-semibold">{mine ? 'אני' : (author?.name ?? 'משתמש')}</span>
                        {!mine && author && <span className="text-slate-gray">{author.role === 'molecule' ? author.org : 'מת״ם'}</span>}
                        <span className="text-slate-gray">· {formatRelativeHe(m.createdAt)}</span>
                        {m.visibility === 'internal' && (
                          <Badge tone="gold">
                            <Lock className="me-1 inline h-3 w-3" aria-hidden />
                            הערה פנימית
                          </Badge>
                        )}
                      </div>
                      <p className="text-[14px] leading-relaxed">{m.body}</p>
                    </li>
                  )
                })}
                {visibleMessages.length === 0 && <li className="text-[14px] text-slate-gray">עדיין אין הודעות</li>}
              </ol>

              {outcome && (
                <div role="status" className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-success-bg px-3 py-2.5 text-[14px] text-success">
                  <span className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                    {outcome}
                  </span>
                  <Link to={home} className="font-semibold underline">חזרה לרשימת העבודה</Link>
                </div>
              )}

              {terminal ? (
                <p className="mt-4 border-t border-hairline pt-3 text-[13px] text-slate-gray">המשימה {statusLabel[task.status]}. אי אפשר להוסיף לה תגובות.</p>
              ) : (
                <div className="mt-4 space-y-2 border-t border-hairline pt-4">
                  {!isMatam && <Pending inline>תגובת הנציג היא הודעה בשיחה בלבד. אין הבחנה בין עדכון למענה מקצועי, והסטטוס אינו משתנה.</Pending>}
                  <ChannelSelect value={visibility} onChange={setVisibility} allowInternal={canPostInternalChatter(currentUser)} label="ערוץ התגובה" audience={audience} />
                  <Textarea
                    id="task-reply"
                    ref={replyRef}
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    placeholder={visibility === 'internal' ? 'הערה לצוות המת״מים…' : isMatam ? 'כתיבת עדכון או שאלה…' : 'מה המענה לבקשה?'}
                    aria-label="תגובה חדשה"
                    className={visibility === 'internal' ? 'bg-warning-bg' : undefined}
                  />
                  <Button onClick={() => void onReply()} disabled={!body.trim()}>
                    {visibility === 'internal' ? 'שמירת הערה' : 'שליחת תגובה'}
                  </Button>
                </div>
              )}
            </Section>

            {!isMatam && !terminal && isWaitingOnUser(task, currentUser.id) && (
              <Proposal title="מענה מקצועי וסיום החלק שלי" note="אפשרויות להכרעה: מסירת מענה מקצועי נפרד מהשיחה, וסימון שהטיפול מצד המשרד הסתיים כדי שהמת״ם יבדוק ויסגור.">
                <div className="flex flex-wrap gap-2">
                  <ProposalAction>מסירת מענה מקצועי</ProposalAction>
                  <ProposalAction>סיימתי את חלקי</ProposalAction>
                </div>
              </Proposal>
            )}
          </>
        }
        side={
          <>
            <Section title={member ? 'האדם' : 'המשפחה'} pending={!isMatam && 'היקף פרטי ההקשר שגלויים לנציג'} padded>
              <div className="text-[15px] font-semibold">{member?.name ?? `משפחת ${unit?.familyName}`}</div>
              <p className="text-[13px] text-slate-gray">{member ? `${member.relation} · ` : ''}{unit?.region}</p>
              {member?.phone && <p className="mt-1 text-[13px]"><PhoneLink phone={member.phone} /></p>}
              {goals.length > 0 && (
                <ul className="mt-3 space-y-2 border-t border-hairline pt-3">
                  {goals.map((g) => (
                    <li key={g.goal.id} className="text-[13px]">
                      <Link to={g.href} className="font-medium text-signal-blue hover:underline">{g.goal.nameHe}</Link>
                      <p className="text-slate-gray">{g.current ? g.current.nameHe : 'טרם התחיל'} · {g.progress.completed} מתוך {g.progress.total} שלבים</p>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                {member && (
                  <Button asChild size="sm" variant="outline">
                    <Link to={`/units/${task.unitId}/people/${member.id}`}>לתיק האישי</Link>
                  </Button>
                )}
                <Button asChild size="sm" variant="outline">
                  <Link to={`/units/${task.unitId}`}>לתיק המשפחה</Link>
                </Button>
              </div>
            </Section>

            <Section title="פרטים" padded>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[13px] [&>dt]:text-slate-gray">
                <dt>תחום</dt>
                <dd>{task.domain} · {task.subDomain}</dd>
                <dt>עדיפות</dt>
                <dd>{priorityLabel[task.priority]}</dd>
                <dt>נפתחה</dt>
                <dd>{formatDateHe(task.createdAt)}{creator && creator.id !== task.ownerId ? ` · ${creator.name}` : ''}</dd>
                <dt>יעד</dt>
                <dd className={isOverdue(task) ? 'font-semibold text-danger' : ''}>{task.dueDate ? formatDateHe(task.dueDate) : 'לא נקבע'}</dd>
              </dl>
            </Section>

            <Section title="משתתפים" padded>
              <ul className="space-y-2.5 text-[13px]">
                {[task.ownerId, ...team].map((id) => {
                  const user = getUser(id)
                  if (!user) return null
                  return (
                    <li key={id}>
                      <div className="font-semibold">{user.name}{id === currentUser.id ? ' (אני)' : ''}</div>
                      <div className="text-slate-gray">
                        {id === task.ownerId ? 'אחראי על המשימה' : (user.org ?? user.title)}
                        {!terminal && !answeredByMe && task.waitingOnIds.includes(id) ? ' · ממתינים למענה' : ''}
                      </div>
                    </li>
                  )
                })}
              </ul>
            </Section>
          </>
        }
      />
    </div>
  )
}
