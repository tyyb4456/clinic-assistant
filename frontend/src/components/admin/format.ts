const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

/** "Today, 3:40 PM", "Yesterday, 9:05 AM" or "12 Dec 2026". */
export function formatWhen(iso: string, now = new Date()): string {
  const date = new Date(iso)
  const days = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000)
  if (days === 0) return `Today, ${timeFormat.format(date)}`
  if (days === 1) return `Yesterday, ${timeFormat.format(date)}`
  return dateFormat.format(date)
}

function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}
