export function formatDate(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

export function daysLeft(days: number): string {
  if (days === 0) return 'Today'
  return days === 1 ? '1 day' : `${days} days`
}

export function doseText(m: { dose_mg: number | null; how_often: string; timing: string }): string {
  return [m.dose_mg && `${m.dose_mg}\u00a0mg`, m.how_often, m.timing].filter(Boolean).join(', ') || 'no dose written'
}

export function errorText(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.'
}
