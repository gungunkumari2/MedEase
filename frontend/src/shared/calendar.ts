const two = (n: number) => String(n).padStart(2, '0')
const stamp = (d: Date) => `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}`

/** `at` is "08:30" for every day, or a date such as "2027-02-09" for one whole day. */
export type Reminder = { title: string; at: string }

/**
 * A calendar file her phone or laptop can open. Many calendars copy their entries to the internet,
 * so a title must never name a medicine, a dose or an illness.
 */
export function calendarFile(reminders: Reminder[], now = new Date()): string {
  const events = reminders.flatMap(({ title, at }, i) => {
    const isDaily = at.includes(':')
    return [
      'BEGIN:VEVENT',
      `UID:${now.getTime()}-${i}@medease.invalid`,
      `DTSTAMP:${now.toISOString().replace(/[-:]|\.\d+/g, '')}`,
      ...(isDaily
        ? [`DTSTART:${stamp(now)}T${at.replace(':', '')}00`, 'DURATION:PT10M', 'RRULE:FREQ=DAILY']
        : [`DTSTART;VALUE=DATE:${at.replaceAll('-', '')}`]),
      `SUMMARY:${title}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${title}`,
      `TRIGGER:${isDaily ? 'PT0M' : '-PT15H'}`, // the day before a visit, at 9 in the morning
      'END:VALARM',
      'END:VEVENT',
    ]
  })
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//MedEase//EN', ...events, 'END:VCALENDAR', ''].join('\r\n')
}

export function saveCalendar(reminders: Reminder[]) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([calendarFile(reminders)], { type: 'text/calendar' }))
  link.download = 'medease-reminder.ics'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
}
