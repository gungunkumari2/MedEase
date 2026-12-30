import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { calendarFile } from '../../shared/calendar'
import { CheckInPage } from './CheckInPage'

afterEach(() => vi.unstubAllGlobals())

const source = { document_id: 7, title: 'Discharge summary', date: '2026-07-19', quote: 'You have trouble breathing, chest pain', origin: 'document' }
const page = {
  today: '2026-12-28', days: ['2026-12-28', '2026-12-27'], check_ins: [], notices: [],
  last_bp: { high: 126, low: 78, doctor_wrote: 'Blood pressure is well controlled.', source: { ...source, date: '2026-11-10' } },
  symptoms: [{ key: 'chest', name: 'Chest pain', urgent: true, source }],
}

test('a check-in needs a feeling, warns at once about an urgent sign, and saves what she tapped', async () => {
  const saved: { url: string; body: string }[] = []
  vi.stubGlobal('fetch', (url: string, options?: RequestInit) => {
    if (options?.method !== 'PUT') return Promise.resolve(new Response(JSON.stringify(page), { status: 200 }))
    const body = options.body as string
    saved.push({ url, body })
    return Promise.resolve(new Response(JSON.stringify({ ...page, check_ins: [{ day: '2026-12-28', ...JSON.parse(body) }] }), { status: 200 }))
  })
  render(<MemoryRouter><CheckInPage /></MemoryRouter>)
  const save = await screen.findByRole('button', { name: /Save my day/ })
  fireEvent.click(save)
  expect(await screen.findByRole('alert')).toHaveTextContent('Please press how you feel first.')
  expect(saved).toEqual([])

  fireEvent.click(screen.getByRole('checkbox', { name: 'Chest pain' }))
  expect(screen.getByText(/get medical help straight away/)).toBeInTheDocument() // before saving
  expect(screen.getByText(source.quote)).toBeInTheDocument()

  // “None of these” and a symptom can never both be ticked.
  const none = screen.getByRole('checkbox', { name: 'None of these' })
  fireEvent.click(none)
  expect(screen.getByRole('checkbox', { name: 'Chest pain' })).not.toBeChecked()
  fireEvent.click(screen.getByRole('checkbox', { name: 'Chest pain' }))
  expect(none).not.toBeChecked()

  // Her last reading is only a guide: the boxes stay empty until she presses or types.
  const upper = screen.getByLabelText('Upper number (systolic)')
  expect(upper).toHaveValue(null)
  fireEvent.click(screen.getByRole('button', { name: 'I measured the same: 126/78' }))
  expect(upper).toHaveValue(126)
  fireEvent.change(upper, { target: { value: '131' } })
  expect(screen.getByText('131/78 mmHg')).toBeInTheDocument()

  fireEvent.click(screen.getByRole('button', { name: 'So-so' }))
  fireEvent.click(screen.getByRole('button', { name: '2 sweet tea' }))
  fireEvent.click(save)
  await waitFor(() => expect(saved).toHaveLength(1))
  expect(saved[0].url).toBe('/api/v1/checkins/2026-12-28')
  expect(await screen.findByText('Saved. Thank you, Maya.')).toBeInTheDocument()
  // Not told stays empty. It is never saved as "no walk".
  expect(JSON.parse(saved[0].body)).toMatchObject({ feeling: 'okay', sweet_tea: 2, walk_minutes: null, symptoms: ['chest'] })
})

test('notes show only on their own day, but an urgent one also stays on today', async () => {
  const day = { feeling: 'good', sweet_tea: 2, walk_minutes: null, symptoms: [], bp_high: null, bp_low: null, note: '' }
  const notice = { source: null, question: '' }
  const data = {
    ...page, days: ['2026-12-28', '2026-12-27', '2026-12-26'],
    check_ins: [{ ...day, day: '2026-12-28' }, { ...day, day: '2026-12-26' }],
    notices: [
      { ...notice, days: ['2026-12-28'], text: 'Tea note', urgent: false },
      { ...notice, days: ['2026-12-26'], text: 'Chest pain note', urgent: true },
    ],
  }
  vi.stubGlobal('fetch', () => Promise.resolve(new Response(JSON.stringify(data), { status: 200 })))
  const { container } = render(<MemoryRouter><CheckInPage /></MemoryRouter>)
  // An ordinary calendar: Monday to Sunday, from left to right. Only the open days can be pressed.
  expect(await screen.findByRole('heading', { name: 'December 2026' })).toBeInTheDocument()
  expect([...container.querySelectorAll('.day b')].map((b) => b.textContent)).toEqual(['21', '22', '23', '24', '25', '26', '27', '28', '29', '30', '31', '1 Jan', '2', '3'])
  expect([...container.querySelectorAll('button.day b')].map((b) => b.textContent)).toEqual(['26', '27', '28'])
  expect(screen.getByRole('button', { name: /^Today, 28 December 2026/ })).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByRole('heading', { name: 'Today, Monday 28 December' })).toBeInTheDocument()
  expect(await screen.findByText('Tea note')).toBeInTheDocument()
  expect(screen.getByText('Chest pain note')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: /^27 December 2026/ }))
  expect(screen.queryByText('What I noticed')).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: /^26 December 2026/ }))
  expect(screen.getByText('Chest pain note')).toBeInTheDocument()
  expect(screen.queryByText('Tea note')).not.toBeInTheDocument()
})

test('a reminder file rings every day, or the day before a visit', () => {
  const now = new Date(2026, 11, 28, 10)
  const daily = calendarFile([{ title: 'Open MedEase', at: '08:30' }], now)
  expect(daily).toContain('DTSTART:20261228T083000\r\n')
  expect(daily).toContain('RRULE:FREQ=DAILY')
  const visit = calendarFile([{ title: 'Clinic visit', at: '2027-02-09' }], now)
  expect(visit).toContain('DTSTART;VALUE=DATE:20270209\r\n')
  expect(visit).toContain('TRIGGER:-PT15H')
  expect(visit).not.toContain('RRULE')
})
