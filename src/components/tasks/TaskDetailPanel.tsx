import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Lock, X } from 'lucide-react'
import { ChannelSelect } from '@/components/tasks/ChannelSelect'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/input'
import { Due, Holder, Reasons, RehabLinks, StatusBadge, SubjectLinks } from '@/components/work/WorkUi'
import { getUser, statusLabel } from '@/data/mock'
import {
  CLOSE_DOCUMENTATION_MIN_CHARS,
  canCloseTask,
  canPostInternalChatter,
} from '@/lib/access'
import { isTerminalTask } from '@/lib/task-queue'
import { cn, formatRelativeHe } from '@/lib/utils'
import { sharedAudience } from '@/lib/work-view'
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
      const message = 'התגובה נשלחה.'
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
      const message = 'המשימה נסגרה.'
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
        ? 'הסימון הוסר.'
        : 'המשימה סומנה.'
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

  const terminal = isTerminalTask(task)
  const audience = sharedAudience(task, currentUser)

  return (
    <div
      className={cn(
        'flex min-h-0 flex-col overflow-hidden bg-paper',
        variant === 'sheet' ? 'h-dvh max-h-dvh' : 'h-full',
      )}
      role={variant === 'sheet' ? 'dialog' : 'complementary'}
      aria-modal={variant === 'sheet' ? true : undefined}
      aria-labelledby={titleId}
    >
      <div className="border-b border-hairline px-4 py-4 sm:px-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <StatusBadge task={task} />
              <Reasons task={task} showFlag />
              <span className="text-[12px] tabular-nums text-slate-gray">{task.number}</span>
            </div>
            <h2 id={titleId} className="mt-2 text-[18px] font-semibold leading-snug text-ink-navy">
              {task.title}
            </h2>
          </div>
          <Button ref={closeRef} size="icon" variant="ghost" className="shrink-0" onClick={onClose} aria-label="סגירת פרטי המשימה">
            <X className="h-5 w-5" aria-hidden />
          </Button>
        </div>
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[13px]">
          <SubjectLinks task={task} />
          {!terminal && <Holder task={task} />}
          {!terminal && <Due task={task} prefix />}
        </div>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
        <div className="space-y-2">
          <p className="text-[14px] leading-relaxed text-ink-navy">{task.description}</p>
          <p className="text-[12px] text-slate-gray">{task.domain} · {task.subDomain}</p>
          <RehabLinks primary={task.rehabPrimaryStageId} secondary={task.rehabSecondaryStageIds} />
        </div>

        <div className="border-t border-hairline pt-3">
          <h3 className="mb-2 text-[14px] font-semibold">שיחה</h3>
          {loadingMessages ? (
            <p className="text-[13px] text-slate-gray" role="status">טוען תגובות…</p>
          ) : messages.length === 0 ? (
            <p className="text-[13px] text-slate-gray">עדיין אין הודעות</p>
          ) : (
            <ul className="space-y-2">
              {messages.map((message) => (
                <li key={message.id} className={cn('rounded-lg px-3 py-2', message.visibility === 'internal' ? 'bg-warning-bg' : 'bg-cloud')}>
                  <div className="mb-0.5 flex flex-wrap items-center gap-2 text-[12px]">
                    <span className="font-semibold">{message.authorId === currentUser.id ? 'אני' : (getUser(message.authorId)?.name ?? 'משתמש')}</span>
                    <span className="text-slate-gray">{formatRelativeHe(message.createdAt)}</span>
                    {message.visibility === 'internal' && (
                      <Badge tone="gold">
                        <Lock className="me-1 inline h-3 w-3" aria-hidden />
                        הערה פנימית
                      </Badge>
                    )}
                  </div>
                  <p className="text-[13px] leading-relaxed">{message.body}</p>
                </li>
              ))}
            </ul>
          )}
        </div>

        {feedback && (
          <p className="rounded-lg bg-success-bg px-3 py-2 text-[13px] font-medium text-success" role="status">
            {feedback}
          </p>
        )}

        {!terminal && !closeOpen && (
          <div className="space-y-2">
            <ChannelSelect value={visibility} onChange={setVisibility} allowInternal={allowInternal} label="ערוץ התגובה" audience={audience} />
            <Textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder={visibility === 'internal' ? 'הערה לצוות המת״מים…' : 'כתיבת עדכון או שאלה…'}
              className="min-h-[72px] text-[14px]"
              aria-label="תגובה למשימה"
            />
            <Button size="sm" disabled={!note.trim() || busy} onClick={() => void postNote()}>
              {visibility === 'internal' ? 'שמירת הערה' : 'שליחת תגובה'}
            </Button>
          </div>
        )}

        {isMatam && !terminal && !closeOpen && (
          <div className="flex flex-wrap gap-2 border-t border-hairline pt-3">
            <Button size="sm" variant="outline" aria-pressed={task.needsAttention} disabled={busy} onClick={() => void onToggleAttention()}>
              {task.needsAttention ? 'הסרת סימון «דורש טיפול»' : 'סימון «דורש טיפול»'}
            </Button>
            {allowClose && (
              <Button size="sm" variant="outline" disabled={busy} onClick={() => setCloseOpen(true)}>
                סגירת משימה
              </Button>
            )}
          </div>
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
              audience={audience}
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
            המשימה {statusLabel[task.status]}. אי אפשר להוסיף לה תגובות.
          </p>
        )}

      </div>

      <div className="mt-auto flex gap-2 border-t border-hairline px-4 py-3">
        <Button size="sm" variant="outline" className="flex-1" asChild>
          <Link to={`/tasks/${task.id}`}>פתיחת המשימה במסך מלא</Link>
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
    .reverse()
}
