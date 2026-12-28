import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Lock, Users, X } from 'lucide-react'
import { ChannelSelect } from '@/components/tasks/ChannelSelect'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/input'
import {
  getMember,
  getUnit,
  getUser,
  priorityLabel,
  statusLabel,
} from '@/data/mock'
import {
  CLOSE_DOCUMENTATION_MIN_CHARS,
  canCloseTask,
  canPostInternalChatter,
} from '@/lib/access'
import { isTerminalTask } from '@/lib/task-queue'
import { cn, formatDateHe, formatRelativeHe } from '@/lib/utils'
import { useApp } from '@/state/AppContext'
import type { ChatterMessage, ChatterVisibility, Task } from '@/types'

export function TaskDetailPanel({
  task,
  variant,
  onClose,
  onAction,
}: {
  task?: Task
  variant: 'side' | 'sheet'
  onClose?: () => void
  onAction?: (message: string) => void
}) {
  const {
    currentUser,
    loadChatter,
    addChatter,
    closeTask,
    toggleNeedsAttention,
    markRepliesSeen,
  } = useApp()
  const titleId = useId()
  const closeRef = useRef<HTMLButtonElement>(null)
  const [messages, setMessages] = useState<ChatterMessage[]>([])
  const [loadingMessages, setLoadingMessages] = useState(Boolean(task))
  const [note, setNote] = useState('')
  const [visibility, setVisibility] = useState<ChatterVisibility>('shared')
  const [closeOpen, setCloseOpen] = useState(false)
  const [closeDoc, setCloseDoc] = useState('')
  const [closeVisibility, setCloseVisibility] =
    useState<ChatterVisibility>('shared')
  const [closeError, setCloseError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const allowInternal = canPostInternalChatter(currentUser)
  const allowClose = canCloseTask(currentUser)
  const isMatam = currentUser.role === 'matam'

  useEffect(() => {
    if (!task) {
      setMessages([])
      return
    }
    markRepliesSeen(task.id)
    let cancelled = false
    void loadChatter(task.id)
      .then((msgs) => {
        if (!cancelled) setMessages(latestMessages(msgs))
      })
      .finally(() => {
        if (!cancelled) setLoadingMessages(false)
      })
    return () => {
      cancelled = true
    }
  }, [task, loadChatter, markRepliesSeen])

  useEffect(() => {
    if (variant !== 'sheet') return
    const previous = document.activeElement as HTMLElement | null
    closeRef.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      previous?.focus?.()
    }
  }, [variant, onClose, task?.id])

  async function postNote() {
    if (!task || !note.trim() || busy) return
    setBusy(true)
    try {
      await addChatter(task.id, note.trim(), visibility)
      setNote('')
      const msgs = await loadChatter(task.id)
      setMessages(latestMessages(msgs))
      const message = 'התגובה נשמרה. הרשימה והמונים עודכנו.'
      setFeedback(message)
      onAction?.(message)
    } finally {
      setBusy(false)
    }
  }

  async function confirmClose() {
    if (!task) return
    if (closeDoc.trim().length < CLOSE_DOCUMENTATION_MIN_CHARS) {
      setCloseError(
        `נדרש תיעוד של לפחות ${CLOSE_DOCUMENTATION_MIN_CHARS} תווים`,
      )
      return
    }
    setBusy(true)
    try {
      const ok = await closeTask(task.id, closeDoc, closeVisibility)
      if (!ok) {
        setCloseError('הסגירה לא בוצעה. בדקו את ההרשאה ואת התיעוד.')
        return
      }
      setCloseOpen(false)
      setCloseDoc('')
      const msgs = await loadChatter(task.id)
      setMessages(latestMessages(msgs))
      const message = 'המשימה נסגרה עם תיעוד. הרשימה והמונים עודכנו.'
      setFeedback(message)
      onAction?.(message)
    } finally {
      setBusy(false)
    }
  }

  async function onToggleAttention() {
    if (!task || !isMatam) return
    setBusy(true)
    try {
      await toggleNeedsAttention(task.id, !task.needsAttention)
      const message = task.needsAttention
        ? 'הוסר סימון דורש טיפול. הרשימה והמונים עודכנו.'
        : 'סומן כדורש טיפול. הרשימה והמונים עודכנו.'
      setFeedback(message)
      onAction?.(message)
    } finally {
      setBusy(false)
    }
  }

  if (!task) {
    return (
      <div className="flex h-full items-center justify-center p-4">
        <p className="text-[13px] text-slate-gray">בחרו משימה מהרשימה</p>
      </div>
    )
  }

  const unit = getUnit(task.unitId)
  const member = getMember(task.unitId, task.memberId)
  const owner = getUser(task.ownerId)
  const waiting = task.waitingOnIds.map(getUser).filter(Boolean)
  const terminal = isTerminalTask(task)

  return (
    <div
      className={cn(
        'flex min-h-0 flex-col overflow-hidden bg-paper',
        variant === 'sheet'
          ? 'h-dvh max-h-dvh'
          : 'h-full max-h-[calc(100dvh-8rem)]',
      )}
      role={variant === 'sheet' ? 'dialog' : 'complementary'}
      aria-modal={variant === 'sheet' ? true : undefined}
      aria-labelledby={titleId}
    >
      <div className="border-b border-hairline px-4 py-4 sm:px-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[12px] font-medium tabular-nums text-mist-gray">
                {task.number}
              </span>
              <Badge tone={statusTone(task.status)}>
                {statusLabel[task.status]}
              </Badge>
              <Badge
                tone={
                  task.priority === 'urgent' || task.priority === 'high'
                    ? 'danger'
                    : 'info'
                }
              >
                {priorityLabel[task.priority]}
              </Badge>
              {task.needsAttention && !terminal && (
                <Badge tone="danger">דורש טיפול</Badge>
              )}
            </div>
            <h2
              id={titleId}
              className="mt-2 text-[16px] font-semibold leading-snug tracking-tight text-ink-navy"
            >
              {task.title}
            </h2>
          </div>
          {variant === 'sheet' && (
            <Button
              ref={closeRef}
              size="sm"
              variant="ghost"
              onClick={onClose}
              aria-label="סגירת פרטי המשימה"
            >
              <X className="h-4 w-4" aria-hidden />
              סגור
            </Button>
          )}
        </div>
        <dl className="mt-3 grid grid-cols-1 gap-1.5 text-[12px] text-slate-gray sm:grid-cols-2">
          <div>
            <dt className="inline">יעד: </dt>
            <dd className="inline font-medium text-ink-navy">
              {task.dueDate ? formatDateHe(task.dueDate) : 'לא נקבע'}
            </dd>
          </div>
          <div>
            <dt className="inline">אחראי: </dt>
            <dd className="inline font-medium text-ink-navy">
              {owner?.name ?? '—'}
            </dd>
          </div>
          <div>
            <dt className="inline">ממתין ל: </dt>
            <dd className="inline font-medium text-ink-navy">
              {waiting.length > 0
                ? waiting.map((person) => person!.name).join(', ')
                : 'אין'}
            </dd>
          </div>
          <div>
            <dt className="inline">אדם: </dt>
            <dd className="inline font-medium text-ink-navy">
              {member ? `${member.name} · ${member.relation}` : 'לא שויך'}
            </dd>
          </div>
        </dl>
        <p className="mt-2 text-[12px] text-slate-gray">
          יחידה:{' '}
          <Link
            to={`/units/${task.unitId}`}
            className="font-medium text-signal-blue hover:underline"
          >
            משפחת {unit?.familyName ?? '—'}
          </Link>
        </p>
      </div>

      <div className="space-y-5 overflow-y-auto px-4 py-4 sm:px-5">
        <div>
          <p className="section-label mb-1.5">תיאור</p>
          <p className="text-[13px] leading-relaxed text-ink-navy">
            {task.description}
          </p>
          <p className="mt-1 text-[12px] text-mist-gray">
            {task.domain} › {task.subDomain}
            {task.activityAffiliation === 'rehab' ? ' · משויכת לשיקום' : ''}
          </p>
        </div>

        <div>
          <p className="section-label mb-1.5">חמש התגובות האחרונות</p>
          {loadingMessages ? (
            <p className="text-[12px] text-slate-gray" role="status">
              טוען תגובות…
            </p>
          ) : messages.length === 0 ? (
            <p className="text-[12px] text-slate-gray">אין תגובות להצגה</p>
          ) : (
            <ul className="space-y-2">
              {messages.map((message) => {
                const author = getUser(message.authorId)
                return (
                  <li
                    key={message.id}
                    className="border-b border-hairline pb-2 last:border-0"
                  >
                    <div className="mb-0.5 flex flex-wrap items-center gap-2 text-[12px]">
                      <span className="font-semibold">
                        {author?.name ?? 'משתמש'}
                      </span>
                      <span className="text-mist-gray">
                        {formatRelativeHe(message.createdAt)}
                      </span>
                      {message.visibility === 'internal' ? (
                        <Badge tone="warning">
                          <Lock className="me-1 inline h-3 w-3" aria-hidden />
                          פנימי
                        </Badge>
                      ) : (
                        <Badge tone="info">
                          <Users className="me-1 inline h-3 w-3" aria-hidden />
                          משותף
                        </Badge>
                      )}
                    </div>
                    <p className="text-[12px] leading-relaxed text-slate-gray">
                      {message.body}
                    </p>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        {!terminal && (
          <div className="space-y-2">
            <p className="section-label">תגובה</p>
            <ChannelSelect
              value={visibility}
              onChange={setVisibility}
              allowInternal={allowInternal}
              label="ערוץ התגובה"
            />
            <p className="text-[12px] text-mist-gray">
              הערוץ הנבחר: {visibility === 'internal' ? 'פנימית' : 'משותפת'}
            </p>
            <Textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="הוסיפו עדכון למשימה…"
              className="min-h-[72px] text-[13px]"
              aria-label="תגובה למשימה"
            />
            <Button
              size="sm"
              disabled={!note.trim() || busy}
              onClick={() => void postNote()}
            >
              פרסום תגובה
            </Button>
          </div>
        )}

        {isMatam && !terminal && (
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant={task.needsAttention ? 'soft' : 'outline'}
              aria-pressed={task.needsAttention}
              disabled={busy}
              onClick={() => void onToggleAttention()}
            >
              {task.needsAttention
                ? 'הסרת סימון דורש טיפול'
                : 'סימון דורש טיפול'}
            </Button>
            {allowClose && (
              <Button
                size="sm"
                variant="success"
                disabled={busy}
                onClick={() => setCloseOpen(true)}
              >
                סגירת משימה
              </Button>
            )}
          </div>
        )}

        {currentUser.role === 'molecule' && (
          <p className="text-[12px] text-slate-gray">
            ניתן להגיב בערוץ המשותף. שינוי סטטוס וסגירה שמורים למת״ם.
          </p>
        )}

        {closeOpen && allowClose && !terminal && (
          <div className="space-y-2 rounded-lg border border-hairline bg-cloud p-3">
            <h3 className="text-[14px] font-semibold">סגירה עם תיעוד</h3>
            <p className="text-[12px] text-slate-gray">
              נדרש תיעוד של לפחות {CLOSE_DOCUMENTATION_MIN_CHARS} תווים.
            </p>
            <ChannelSelect
              value={closeVisibility}
              onChange={setCloseVisibility}
              allowInternal={allowInternal}
              label="ערוץ תיעוד הסגירה"
            />
            <Textarea
              value={closeDoc}
              onChange={(event) => {
                setCloseDoc(event.target.value)
                setCloseError(null)
              }}
              aria-label="תיעוד סגירה"
              placeholder="תארו את סיכום הטיפול והסיבה לסגירה…"
            />
            <p className="text-[12px] text-mist-gray">
              {closeDoc.trim().length}/{CLOSE_DOCUMENTATION_MIN_CHARS} תווים
            </p>
            {closeError && (
              <p className="text-[13px] text-danger" role="alert">
                {closeError}
              </p>
            )}
            <div className="flex gap-2">
              <Button
                size="sm"
                disabled={busy}
                onClick={() => void confirmClose()}
              >
                אישור סגירה
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setCloseOpen(false)
                  setCloseError(null)
                }}
              >
                ביטול
              </Button>
            </div>
          </div>
        )}

        {terminal && (
          <p className="text-[12px] text-slate-gray">
            המשימה {statusLabel[task.status]}. תגובה, סימון טיפול וסגירה אינם
            זמינים.
          </p>
        )}

        {feedback && (
          <p className="text-[13px] font-medium text-ink-navy" role="status">
            {feedback}
          </p>
        )}
      </div>

      <div className="mt-auto flex gap-2 border-t border-hairline px-4 py-3">
        <Button size="sm" className="flex-1" asChild>
          <Link to={`/tasks/${task.id}`}>מעבר לתיק המלא</Link>
        </Button>
        {variant === 'sheet' && (
          <Button size="sm" variant="outline" onClick={onClose}>
            חזרה לרשימה
          </Button>
        )}
      </div>
    </div>
  )
}

function latestMessages(messages: ChatterMessage[]) {
  return [...messages]
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    )
    .slice(0, 5)
}

function statusTone(status: Task['status']) {
  switch (status) {
    case 'waiting':
      return 'warning' as const
    case 'done':
    case 'closed':
      return 'success' as const
    case 'in_progress':
      return 'blue' as const
    default:
      return 'muted' as const
  }
}
