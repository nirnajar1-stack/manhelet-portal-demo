import { cn } from '@/lib/utils'
import type { ChatterVisibility } from '@/types'

export function ChannelSelect({
  value,
  onChange,
  allowInternal,
  label = 'ערוץ',
}: {
  value: ChatterVisibility
  onChange: (value: ChatterVisibility) => void
  allowInternal: boolean
  label?: string
}) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
      <button
        type="button"
        aria-pressed={value === 'shared'}
        onClick={() => onChange('shared')}
        className={cn(
          'min-h-9 rounded-md px-2.5 py-1 text-[12px] font-medium',
          value === 'shared'
            ? 'bg-badge-bg text-signal-blue'
            : 'text-slate-gray hover:bg-soft-cyan',
        )}
      >
        משותפת
      </button>
      {allowInternal && (
        <button
          type="button"
          aria-pressed={value === 'internal'}
          onClick={() => onChange('internal')}
          className={cn(
            'min-h-9 rounded-md px-2.5 py-1 text-[12px] font-medium',
            value === 'internal'
              ? 'bg-warning-bg text-warning-text'
              : 'text-slate-gray hover:bg-soft-cyan',
          )}
        >
          פנימית
        </button>
      )}
    </div>
  )
}
