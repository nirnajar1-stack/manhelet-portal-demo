import { Lock, Users } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { ChatterVisibility } from '@/types'

export function ChannelSelect({
  value,
  onChange,
  allowInternal,
  label = 'ערוץ',
  audience,
}: {
  value: ChatterVisibility
  onChange: (value: ChatterVisibility) => void
  allowInternal: boolean
  label?: string
  audience?: string
}) {
  const shared = audience ? `גלוי ל${audience}` : 'גלוי לכל המשתתפים במשימה'
  if (!allowInternal) {
    return (
      <p className="flex items-center gap-1.5 text-[13px] text-slate-gray">
        <Users className="h-4 w-4 shrink-0" aria-hidden />
        תגובה משותפת · {shared}
      </p>
    )
  }
  return (
    <div className="space-y-1.5">
      <div className="inline-flex rounded-[10px] border border-hairline bg-paper p-0.5" role="group" aria-label={label}>
        {(
          [
            ['shared', 'תגובה משותפת', Users],
            ['internal', 'הערה פנימית', Lock],
          ] as const
        ).map(([id, text, Icon]) => (
          <button
            key={id}
            type="button"
            aria-pressed={value === id}
            onClick={() => onChange(id)}
            className={cn(
              'inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-[13px] font-medium',
              value === id ? (id === 'internal' ? 'bg-gold text-ink-navy' : 'bg-ink-navy text-paper') : 'text-slate-gray hover:bg-soft-cyan',
            )}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden />
            {text}
          </button>
        ))}
      </div>
      <p className="text-[12px] text-slate-gray">{value === 'internal' ? 'גלוי למת״מים בלבד' : shared}</p>
    </div>
  )
}
