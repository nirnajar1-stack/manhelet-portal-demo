import { now as clockNow } from '@/lib/demo-clock'
import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatRelativeHe(iso: string): string {
  const date = new Date(iso)
  const now = clockNow()
  const mins = Math.floor((now.getTime() - date.getTime()) / 60000)
  if (mins < 1) return 'עכשיו'
  if (mins < 60) return mins === 1 ? 'לפני דקה' : `לפני ${mins} דק׳`
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const days = Math.round((startOf(now) - startOf(date)) / 86400000)
  if (days <= 0) {
    const hours = Math.floor(mins / 60)
    if (hours === 1) return 'לפני שעה'
    if (hours === 2) return 'לפני שעתיים'
    return `לפני ${hours} שע׳`
  }
  if (days === 1) return 'אתמול'
  if (days === 2) return 'לפני יומיים'
  if (days < 7) return `לפני ${days} ימים`
  return date.toLocaleDateString('he-IL')
}

/** Calendar date as written, independent of the machine time zone. */
export function formatDateHe(isoDate: string): string {
  const [year, month, day] = isoDate.slice(0, 10).split('-').map(Number)
  if (!year || !month || !day) return isoDate
  return new Intl.DateTimeFormat('he-IL', {
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day)))
}

export function greetingHe(now = clockNow()): string {
  const h = now.getHours()
  if (h < 12) return 'בוקר טוב'
  if (h < 17) return 'צהריים טובים'
  if (h < 21) return 'ערב טוב'
  return 'לילה טוב'
}
