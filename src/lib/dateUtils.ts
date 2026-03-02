import {
  startOfDay,
  eachDayOfInterval,
  format,
  differenceInCalendarDays,
  addDays,
  subDays,
  isAfter,
  isBefore,
  isSameDay,
  parseISO,
} from 'date-fns'

export function toStartOfDay(date: Date | string): Date {
  const d = typeof date === 'string' ? parseISO(date) : date
  return startOfDay(d)
}

export function daysBetween(a: Date | string, b: Date | string): number {
  return differenceInCalendarDays(
    toStartOfDay(b),
    toStartOfDay(a)
  )
}

export function getDayRange(
  start: Date,
  end: Date,
  paddingDays = 3
): Date[] {
  const padded = {
    start: subDays(startOfDay(start), paddingDays),
    end: addDays(startOfDay(end), paddingDays),
  }
  return eachDayOfInterval(padded)
}

export function formatDate(date: Date, pattern = 'MMM d'): string {
  return format(date, pattern)
}

export function formatMonthYear(date: Date): string {
  return format(date, 'MMM yyyy')
}

export function isOverdue(dueDate: string | null): boolean {
  if (!dueDate) return false
  return isBefore(toStartOfDay(dueDate), startOfDay(new Date()))
}

export function isToday(date: Date): boolean {
  return isSameDay(date, new Date())
}

export { addDays, subDays, isAfter, isBefore, startOfDay, parseISO }
