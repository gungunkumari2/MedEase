import { StrictMode } from 'react'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { App } from './App'
import { parts } from './shared/parts'
import { ReadAloud } from './shared/ReadAloud'
import { AskPage } from './features/ask/AskPage'
import { ChatContext, useChatState } from './features/ask/useChat'
import { Review } from './features/documents/DocumentPage'
import { Picture } from './features/documents/Picture'
import { DashboardPage } from './features/home/DashboardPage'
import { PaperMedicines } from './features/strips/PaperMedicines'
import { MedicineCard, StripCard } from './features/strips/StripsPage'
import { points } from './features/visit/points'
import { Chart, ResultsPage } from './features/results/ResultsPage'
import { DoctorPage } from './features/visit/DoctorPage'
import { api, PIN_NEEDED } from './shared/api'
import { daysLeft } from './shared/format'

function WithChat({ children }: { children: React.ReactNode }) {
  return <ChatContext value={useChatState()}>{children}</ChatContext>
}
const show = (ui: React.ReactNode, at = '/') =>
  render(<MemoryRouter initialEntries={[at]}><WithChat>{ui}</WithChat></MemoryRouter>)

function reply(status: number, body: unknown) {
  return Promise.resolve(new Response(JSON.stringify(body), { status }))
}

// Less motion, so an answer is one piece of text. The word-by-word test turns it on.
beforeEach(() => { vi.stubGlobal('matchMedia', () => ({ matches: false })) })
afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
  sessionStorage.clear()
})

test('a stopped strip says so in words and shows its source', () => {
  show(
    <StripCard
      onChange={() => {}}
      strip={{
        id: 1, name: 'Amlodipine', strength_mg: 5, verdict: 'stopped',
        message: 'Your records say this medicine was stopped.',
        record: {
          medicine: 'Amlodipine', status: 'stopped', dose_mg: 5, how_often: '', timing: '',
          since: '2026-05-12', conflicts: [],
          sources: [{ document_id: 5, title: 'Outpatient visit note', date: '2026-05-12', quote: 'Amlodipine Stopped Do not take', origin: 'document' }],
        },
      }}
    />,
  )
  expect(screen.getByText('Stopped')).toBeInTheDocument()
  expect(screen.getByText('Stopped on 12 May 2026')).toBeInTheDocument()
  expect(screen.getByText('Amlodipine Stopped Do not take')).toBeInTheDocument()
  expect(screen.getByText('From your documents')).toBeInTheDocument()
})

test('an unknown answer can be saved for the visit', async () => {
  const calls: string[] = []
  vi.stubGlobal('fetch', (url: string) => {
    calls.push(url)
    if (url.endsWith('/ask')) return reply(200, { kind: 'not_known', answer: "Your records don't say.", sources: [] })
    return reply(200, [])
  })
  show(<AskPage />)
  fireEvent.click(screen.getByRole('button', { name: 'My medicines' }))
  fireEvent.click(screen.getByRole('button', { name: 'Why was amlodipine stopped?' }))
  expect(await screen.findByText("Your records don't say.")).toBeInTheDocument()
  fireEvent.click(screen.getByText('Ask this at my visit'))
  expect(await screen.findByText('Added to your visit ✓')).toBeDisabled()
  expect(calls).toContain('/api/v1/visit/questions')
})

test('a topic opens its questions, and Escape or a press elsewhere closes them', () => {
  vi.stubGlobal('fetch', () => reply(200, []))
  show(<AskPage />)
  const topic = screen.getByRole('button', { name: 'My results' })
  const questions = () => screen.queryByRole('group', { name: 'My results' })
  expect(questions()).toBeNull()
  fireEvent.click(topic)
  expect(questions()).toHaveTextContent('Is my cholesterol okay?')
  fireEvent.keyDown(topic, { key: 'Escape' })
  expect(questions()).toBeNull()
  fireEvent.click(topic)
  fireEvent.pointerDown(document.body)
  expect(questions()).toBeNull()
})

test('a suggested fact is shown beside the original line', () => {
  const onDecide = vi.fn()
  const fact = {
    id: 3, kind: 'medicine' as const, medicine: 'Losartan', action: 'changed', dose_mg: 25,
    how_often: 'once daily', timing: 'morning', quote: 'Losartan reduced to 25 mg once daily, morning.',
  }
  show(<Review suggestions={[fact]} onDecide={onDecide} />)
  expect(screen.getByText('Losartan: changed to 25 mg, once daily, morning')).toBeInTheDocument()
  expect(screen.getByText(fact.quote)).toBeInTheDocument()
  fireEvent.click(screen.getByText('No'))
  expect(onDecide).toHaveBeenCalledWith(fact, false)
})

test('a locked portal asks for the PIN', async () => {
  vi.stubGlobal('fetch', () => reply(401, { error: { code: 'PIN_NEEDED', message: 'Enter your PIN.' } }))
  const onLock = vi.fn()
  window.addEventListener(PIN_NEEDED, onLock)
  await expect(api('/medicines')).rejects.toThrow('Enter your PIN.')
  expect(onLock).toHaveBeenCalled()
  window.removeEventListener(PIN_NEEDED, onLock)
})

test('she can move between every screen', async () => {
  vi.stubGlobal('scrollTo', () => ({ interrupted: false })) // what newer browsers return
  vi.stubGlobal('fetch', (url: string) =>
    reply(200, url.endsWith('/visit') ? { date: null, later: [], prepare: [], questions: [], allergies: [] }
      : url.endsWith('/results') ? { tests: [], assessment: null } : []),
  )
  show(<App />)
  // The opening page has the sign-in, with no way into her records and no chat. One press opens her home.
  expect(screen.getByRole('heading', { name: 'Welcome, Maya' })).toBeInTheDocument()
  expect(screen.getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/#more', '/#how', '/#what', '/#how', '/#safe', '/#questions'])
  expect(screen.queryByRole('button', { name: 'Chat' })).toBeNull()
  fireEvent.click(screen.getAllByRole('button', { name: 'Sign in as Maya' })[0])
  expect(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('link', { name: 'Sign out' })).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Namaste, Maya' })).toBeInTheDocument()
  expect(screen.getByText('Gungun Kumari')).toBeInTheDocument()
  const menu = within(screen.getByRole('navigation', { name: 'Main' }))
  for (const [tab, heading] of [
    ['Ask', 'Ask about your papers'],
    ['Papers', 'My papers'],
    ['My visit', 'My next visit'],
    ['Medicines', 'My medicines'],
    ['Home', 'Namaste, Maya'],
  ]) {
    fireEvent.click(menu.getByRole('link', { name: tab }))
    expect(await screen.findByRole('heading', { name: heading, level: 1 })).toBeInTheDocument()
  }
  // On a phone, the button beside the logo opens the same places, also on Home.
  const phoneMenu = document.getElementById('phone-menu')!
  expect(screen.getByRole('button', { name: 'Menu' })).toHaveAttribute('popovertarget', 'phone-menu')
  expect(within(phoneMenu).getAllByRole('link', { hidden: true })).toHaveLength(8)
  // Home has the cards, so no side menu. Every other page has it, and it shows where she is.
  expect(screen.queryByRole('navigation', { name: 'All pages' })).toBeNull()
  fireEvent.click(menu.getByRole('link', { name: 'Papers' }))
  const side = within(screen.getByRole('navigation', { name: 'All pages' }))
  fireEvent.click(side.getByRole('link', { name: 'My history' }))
  fireEvent.click(side.getByRole('link', { name: 'My results' }))
  expect(await screen.findByRole('heading', { name: 'My results this year', level: 1 })).toBeInTheDocument()
  expect(side.getByRole('link', { current: 'page' })).toHaveTextContent('My results')
  // Closed, the side menu stays as a slim strip with every place on it, on other pages too, until she opens it again.
  fireEvent.click(side.getByRole('button', { name: 'Close this menu' }))
  fireEvent.click(side.getByRole('link', { name: 'My papers' }))
  expect(await screen.findByRole('heading', { name: 'My papers', level: 1 })).toBeInTheDocument()
  expect(side.getByRole('button', { name: 'Open the menu' })).toHaveTextContent('Menu')
  fireEvent.click(side.getByRole('button', { name: 'Open the menu' }))
  expect(side.getByRole('button', { name: 'Close this menu' })).toBeInTheDocument()
  // Going back opens the page she came from, not always the same one.
  fireEvent.click(menu.getByRole('link', { name: 'Papers' }))
  fireEvent.click(menu.getByRole('link', { name: 'Ask' }))
  fireEvent.click(screen.getByRole('link', { name: 'Go back' }))
  expect(await screen.findByRole('heading', { name: 'My papers', level: 1 })).toBeInTheDocument()
  fireEvent.click(menu.getByRole('link', { name: 'Sign out' }))
  expect(screen.getByRole('heading', { name: 'Welcome, Maya' })).toBeInTheDocument()
})

const quote = { document_id: 5, title: 'Visit note', date: '2026-05-12', quote: 'words', origin: 'document' }

function stubRecords(calls: string[] = []) {
  const medicine = { status: 'current', how_often: '', timing: '', since: '2026-05-12', sources: [quote], conflicts: [] }
  const readings = [1, 2, 3, 4, 5, 6].map((n) => ({ date: `2026-0${n}-01`, value: `${n}.5`, source: quote }))
  vi.stubGlobal('fetch', (url: string) => {
    calls.push(url)
    if (url.endsWith('/visit')) return reply(200, { date: '2027-02-09', days_left: 1, source: quote, later: [{ date: '2027-03-02', source: quote }], prepare: [], questions: [{ id: 1, text: 'Do I need a vaccine?', asked: false }], allergies: [{ ...quote, quote: 'Penicillin (skin rash).' }] })
    if (url.endsWith('/checkins')) return reply(200, { today: '2026-12-28', days: [], notices: [], symptoms: [], check_ins: [{ day: '2026-12-28', feeling: 'okay', sweet_tea: 1, walk_minutes: null, symptoms: [], bp_high: 130, bp_low: 80, note: '' }] })
    if (url.endsWith('/results')) return reply(200, { tests: [{ test: 'HbA1c', unit: '%', readings }], assessment: null })
    if (url.endsWith('/medicines')) return reply(200, [
      { ...medicine, medicine: 'Metformin', dose_mg: 1000, conflicts: [{ ...quote, dose_mg: 500 }] },
      { ...medicine, medicine: 'Aspirin', dose_mg: null },
      { ...medicine, medicine: 'Amlodipine', status: 'stopped' },
    ])
    if (url.endsWith('/ask')) return reply(200, { kind: 'not_known', answer: "Your records don't say.", sources: [] })
    return reply(200, [])
  })
}

test('the home page shows three facts with their source, and leads to every other page once', async () => {
  stubRecords()
  show(<DashboardPage />)
  expect(await screen.findByText('2 medicines now')).toBeInTheDocument()
  expect(screen.getByText('Metformin, Aspirin')).toBeInTheDocument()
  expect(await screen.findByText('1 day')).toBeInTheDocument()
  expect(screen.getByText('Your papers also give another date')).toBeInTheDocument()
  expect(await screen.findByText('6.5 %')).toBeInTheDocument()
  expect(screen.getAllByText('From your documents')).toHaveLength(1) // all three share it
  const places = screen.getAllByRole('link').map((a) => a.getAttribute('href'))
  expect(new Set(places).size).toBe(places.length)
  expect([daysLeft(0), daysLeft(43)]).toEqual(['Today', '43 days'])
})

test('when the facts come from different places, each card says its own', async () => {
  stubRecords()
  const records = fetch
  vi.stubGlobal('fetch', async (url: string) => {
    const answer = await (await records(url)).json()
    return reply(200, url.endsWith('/visit') ? { ...answer, source: { ...answer.source, origin: 'added' } } : answer)
  })
  show(<DashboardPage />)
  expect(await screen.findByText('Added by you')).toBeInTheDocument()
  await waitFor(() => expect(screen.getAllByText('From your documents')).toHaveLength(2))
})

test('a check-in page left open overnight starts again on the new day', async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 30, 22) })
  try {
    sessionStorage.setItem('medease-signed-in', 'yes')
    vi.stubGlobal('fetch', (url: string) => {
      const today = `2026-12-${new Date().getDate()}`
      return reply(200, url.endsWith('/checkins') ? { today, days: [today], notices: [], symptoms: [], check_ins: [{ day: '2026-12-30', feeling: 'good', sweet_tea: 1, walk_minutes: null, symptoms: [], bp_high: null, bp_low: null, note: '' }] } : [])
    })
    render(<MemoryRouter initialEntries={['/today']}><App /></MemoryRouter>)
    expect(await screen.findByRole('heading', { name: 'Today, Wednesday 30 December' })).toBeInTheDocument()
    expect(screen.getByText('1 cup')).toBeInTheDocument()
    vi.setSystemTime(new Date(2026, 11, 31, 8))
    fireEvent(document, new Event('visibilitychange'))
    expect(await screen.findByRole('heading', { name: 'Today, Thursday 31 December' })).toBeInTheDocument()
    expect(screen.queryByText('1 cup')).toBeNull()
  } finally {
    vi.useRealTimers()
  }
})

test('if loading fails, the home page does not look like empty records', async () => {
  vi.stubGlobal('fetch', () => reply(500, null))
  show(<DashboardPage />)
  expect(await screen.findByRole('alert')).toBeInTheDocument()
  expect(screen.getAllByText('…')).toHaveLength(3)
  expect(screen.queryByText('No date yet')).toBeNull()
})

test('a question is asked exactly once', async () => {
  const calls: string[] = []
  stubRecords(calls)
  render(
    <StrictMode>
      <MemoryRouter initialEntries={['/ask']}>
        <WithChat><Routes>
          <Route path="/ask" element={<AskPage />} />
        </Routes></WithChat>
      </MemoryRouter>
    </StrictMode>,
  )
  fireEvent.change(screen.getByLabelText('Your question'), { target: { value: 'What was azithromycin for?' } })
  fireEvent.click(screen.getByRole('button', { name: 'Ask' }))
  expect(await screen.findByText("Your records don't say.")).toBeInTheDocument()
  expect(calls.filter((url) => url.endsWith('/ask'))).toHaveLength(1)
})

test('blocked browser storage does not stop the app', async () => {
  const blocked = () => { throw new Error('blocked') }
  vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked })
  vi.stubGlobal('scrollTo', () => {})
  vi.stubGlobal('fetch', () => reply(200, []))
  show(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Papers' }))
  expect(await screen.findByRole('heading', { name: 'My papers', level: 1 })).toBeInTheDocument()
})

test('the helper opens on any page, guides her, and keeps the conversation', async () => {
  vi.stubGlobal('scrollTo', () => {})
  const sent: string[] = []
  vi.stubGlobal('fetch', (url: string, init?: RequestInit) => {
    if (url.endsWith('/ask')) {
      sent.push(String(init?.body))
      return reply(200, { kind: 'guide', about: 'What is losartan?', answer: 'Your papers are here.', sources: [], links: [{ to: '/papers', name: 'My papers' }] })
    }
    return url.endsWith('/papers') || url.endsWith('/documents') ? reply(200, []) : new Promise(() => {})
  })
  render(<MemoryRouter initialEntries={['/history']}><App /></MemoryRouter>)
  fireEvent.click(screen.getAllByRole('button', { name: 'Sign in as Maya' })[0])
  expect(screen.getByRole('heading', { name: 'Namaste, Maya' })).toBeInTheDocument() // always her home page
  fireEvent.click(screen.getByRole('button', { name: 'Chat' }))
  fireEvent.click(screen.getByRole('button', { name: 'Website help' }))
  fireEvent.click(screen.getByText('How do I add a paper?'))
  fireEvent.click(await screen.findByRole('link', { name: 'Open My papers' }))
  expect(await screen.findByRole('heading', { name: 'My papers', level: 1 })).toBeInTheDocument()
  expect(screen.queryByRole('dialog')).toBeNull() // out of the way, so she sees the page
  fireEvent.click(screen.getByRole('button', { name: 'Chat' }))
  expect(screen.getByText('Your papers are here.')).toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('Your question'), { target: { value: 'Why was it started?' } })
  fireEvent.click(screen.getByRole('button', { name: 'Ask' }))
  expect(JSON.parse(sent[1])).toEqual({ question: 'Why was it started?', previous: 'What is losartan?' })
  await screen.findAllByText('Your papers are here.')
  fireEvent.keyDown(window, { key: 'Escape' })
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('an answer is read aloud only with a voice on this device', async () => {
  const speak = vi.fn()
  const voices = [{ localService: false, lang: 'en-US', name: 'online' }]
  vi.stubGlobal('speechSynthesis', { getVoices: () => voices, speak, cancel: vi.fn() })
  vi.stubGlobal('SpeechSynthesisUtterance', class { voice = null })
  stubRecords()
  const { unmount } = show(<AskPage />)
  fireEvent.click(screen.getByRole('button', { name: 'My medicines' }))
  fireEvent.click(screen.getByRole('button', { name: 'Why was amlodipine stopped?' }))
  await screen.findByText("Your records don't say.")
  expect(screen.queryByRole('button', { name: /Read it to me/ })).toBeNull()
  unmount()

  voices.push({ localService: true, lang: 'en-GB', name: 'on this device' })
  show(<AskPage />)
  fireEvent.click(screen.getByRole('button', { name: 'My medicines' }))
  fireEvent.click(screen.getByRole('button', { name: 'Why was amlodipine stopped?' }))
  fireEvent.click(await screen.findByRole('button', { name: /Read it to me/ }))
  expect(speak.mock.calls[0][0].voice.name).toBe('on this device')
  cleanup()

  // An Indian woman's voice comes first, and the better version of it before that.
  voices.push(...['Rishi', 'Tara', 'Tara (Enhanced)'].map((name) => ({ localService: true, lang: 'en-IN', name })))
  show(<AskPage />)
  fireEvent.click(screen.getByRole('button', { name: 'My medicines' }))
  fireEvent.click(screen.getByRole('button', { name: 'Why was amlodipine stopped?' }))
  fireEvent.click(await screen.findByRole('button', { name: /Read it to me/ }))
  expect(speak.mock.calls[1][0].voice.name).toBe('Tara (Enhanced)')
})

test('a paper is drawn with words beside every picture, and old doses carry their date', () => {
  show(
    <Picture date="2026-05-12" sections={[
      { heading: 'Diabetes', text: '', step: 'found', items: [{
        type: 'range', name: 'HbA1c', value: '7.2', unit: '%', limit: 'below 5.7',
        before: '8.1', before_date: '2026-02-10', band: [0, 60], spot: 76, place: 'above',
      }] },
      { heading: 'Medicine changes', text: '', step: 'medicines', items: [
        { type: 'medicine', name: 'Amlodipine', action: 'Stopped', dose: null, details: ['Do not take'] },
      ] },
    ]} />,
  )
  expect(screen.getByText('Above the range')).toBeInTheDocument()
  expect(screen.getByText('The paper’s range: below 5.7')).toBeInTheDocument()
  expect(screen.getByText('Before: 8.1')).toBeInTheDocument()
  expect(screen.getByText('“Before” means 10 February 2026.')).toBeInTheDocument()
  expect(screen.getByText('Stopped')).toBeInTheDocument()
  expect(screen.getByText(/Written on 12 May 2026. Doses can change later/)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'See my medicines now' })).toHaveAttribute('href', '/medicines')
})

test('the laptop reads with its own voice when it has one, and stops when she asks', async () => {
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
  const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} }))
  const sent: string[] = []
  vi.stubGlobal('fetch', async (_url: string, options?: RequestInit) => {
    if (options?.method !== 'POST') return reply(200, { ready: true })
    sent.push(options.body as string)
    return { ok: true, blob: async () => new Blob() }
  })
  const [one, two] = ['Your next visit is on 9 February 2027 in the morning. ', 'Bring your papers.']
  render(<ReadAloud text={one + two} />)
  await vi.waitFor(() => expect(sent.map((s) => JSON.parse(s).text)).toEqual([one])) // made before she presses
  fireEvent.click(await screen.findByRole('button', { name: /Read it to me/ }))
  await vi.waitFor(() => expect(play).toHaveBeenCalledOnce())
  expect(sent.map((s) => JSON.parse(s).text)).toEqual([one, two]) // the next part is made while the first plays
  fireEvent.ended(play.mock.contexts[0] as HTMLAudioElement)
  await vi.waitFor(() => expect(play).toHaveBeenCalledTimes(2))
  fireEvent.click(screen.getByRole('button', { name: /Stop reading/ }))
  expect(pause).toHaveBeenCalled()
  expect(screen.getByRole('button', { name: /Read it to me/ })).toBeInTheDocument()
  vi.restoreAllMocks()
})

test('reading in parts never loses a word', () => {
  const text = 'Hello.\nYour records say metformin 1000 mg, 2.5 times. Ask Dr. B. Sample!\n\nThis line has no full stop but it is quite long\nThe end'
  expect(parts(text).join('')).toBe(text)
  expect(parts(text).length).toBeGreaterThan(2)
  expect(parts('  ')).toEqual([])
})

test('a checked answer appears word by word, but an urgent one at once', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  let answer = { kind: 'answer', answer: 'Your next visit is soon.', sources: [] }
  let send = () => {}
  vi.stubGlobal('fetch', (url: string) => (url.endsWith('/ask') ? new Promise((done) => { send = () => done(reply(200, answer)) }) : reply(200, [])))
  const { container } = show(<AskPage />)
  const words = () => container.querySelectorAll('.word').length
  const ask = () => {
    fireEvent.change(screen.getByLabelText('Your question'), { target: { value: 'Tell me' } })
    fireEvent.click(screen.getByRole('button', { name: 'Ask' }))
  }
  ask()
  expect(screen.getByRole('status')).toHaveTextContent('Looking in your papers')
  expect(words()).toBe(0) // nothing is shown before the checked answer is here
  send()
  await vi.waitFor(() => expect(words()).toBe(5))
  expect(container).toHaveTextContent('Your next visit is soon.')
  answer = { kind: 'urgent', answer: 'Get medical help now.', sources: [] }
  ask()
  send()
  expect(await screen.findByText('Get medical help now.')).toBeInTheDocument()
  expect(words()).toBe(5)
})

test('the page for her doctor shows allergies, disagreements and questions with their source', async () => {
  stubRecords()
  show(<DoctorPage />)
  expect(await screen.findByText('Penicillin (skin rash).')).toBeInTheDocument()
  expect(screen.getByRole('article')).toHaveTextContent('Please check Metformin. Visit note, 12 May 2026, says 500 mg (told by the patient, not checked)')
  expect(screen.getByText('Do I need a vaccine?')).toBeInTheDocument()
  expect(screen.getByRole('article')).toHaveTextContent('blood pressure 130/80 mmHg (measured by the patient)')
  expect(screen.getByRole('article')).toHaveTextContent('Visit note: 1 January 2026 (written on 12 May 2026), 1 February 2026 (written on 12 May 2026)')
  expect(screen.getByRole('img', { name: /HbA1c: .*2.5 % on 1 February 2026/ })).toBeInTheDocument()
  expect(screen.getByRole('article')).toHaveTextContent('From her papers, unless a line says something else')
  expect(screen.getAllByText('Visit note, 12 May 2026').length).toBeGreaterThan(1)
})

test('parts of a page move in each time they come into view, and never if she asked for less motion', async () => {
  vi.stubGlobal('scrollTo', () => {})
  let report: (entries: { isIntersecting: boolean; target: Element }[]) => void = () => {}
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback: typeof report) { report = callback }
    observe() {}
    disconnect() {}
  })
  const running: { onfinish?: () => void }[] = []
  const animate = vi.fn(() => {
    running.push({})
    return running[running.length - 1]
  })
  Element.prototype.animate = animate as unknown as typeof Element.prototype.animate
  // jsdom gives every part an empty box, so place them all on the screen.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ top: 10, bottom: 50, left: 0, width: 10 } as DOMRect)
  let reduced = true
  vi.stubGlobal('matchMedia', () => ({ matches: reduced }))
  try {
    const first = show(<App />)
    expect(animate).not.toHaveBeenCalled()
    first.unmount()

    reduced = false
    show(<App />)
    const target = screen.getByRole('heading', { level: 1 })
    const plays = () => animate.mock.contexts.filter((el) => (el as unknown) === target).length
    expect(plays()).toBe(1)
    // Its own movement takes it off the screen and back: not a new visit.
    report([{ isIntersecting: false, target }])
    report([{ isIntersecting: true, target }])
    running.forEach((r) => r.onfinish?.())
    report([{ isIntersecting: true, target }])
    expect(plays()).toBe(1)
    // She scrolls away and comes back.
    report([{ isIntersecting: false, target }])
    report([{ isIntersecting: true, target }])
    expect(plays()).toBe(2)
    // Pages with her records stay still.
    vi.stubGlobal('fetch', () => new Promise(() => {}))
    animate.mockClear()
    fireEvent.click(screen.getAllByRole('button', { name: 'Sign in as Maya' })[0])
    await screen.findByRole('heading', { name: 'Namaste, Maya' })
    expect(animate).not.toHaveBeenCalled()
  } finally {
    vi.restoreAllMocks()
    delete (Element.prototype as Partial<Element>).animate
  }
})

test.each(['/dashboard', '/sign-out', '/papers/3'])('at %s she signs in first, and that opens her home page', (at) => {
  vi.stubGlobal('scrollTo', () => {})
  const fetched = vi.fn(() => new Promise(() => {}))
  vi.stubGlobal('fetch', fetched)
  show(<App />, at)
  expect(fetched).not.toHaveBeenCalled()
  fireEvent.click(screen.getAllByRole('button', { name: 'Sign in as Maya' })[0])
  expect(screen.getByRole('heading', { name: 'Namaste, Maya' })).toBeInTheDocument()
})

test('each paper lists its medicines, and a paper without any says so', async () => {
  const paper = { document_id: 1, title: 'Visit note', date: '2026-05-12', origin: 'document', medicines: [], also: '', quotes: [] }
  const line = { how_often: 'once daily', timing: '' }
  vi.stubGlobal('fetch', () => reply(200, [
    { ...paper, medicines: [{ ...line, medicine: 'Losartan', action: 'started', dose_mg: 50 }, { ...line, medicine: 'Amlodipine', action: 'stopped', dose_mg: null }] },
    { ...paper, document_id: 2, title: 'Older note', medicines: [{ ...line, medicine: 'Amlodipine', action: 'started', dose_mg: 5 }] },
    { ...paper, document_id: 3, title: 'Lab report' },
  ]))
  show(<PaperMedicines />)
  expect(await screen.findByText(/3 papers name 2 medicines in all/)).toBeInTheDocument() // Amlodipine counts once
  expect(screen.getByText('No medicine listed')).toBeInTheDocument()
  expect(screen.getByText('Losartan').closest('li')).toHaveTextContent('Started')
  expect(screen.queryByRole('button', { name: /Show all/ })).toBeNull()
})

test('a medicine card shows its dose, and explains under its paper when another paper disagrees', () => {
  const m = { medicine: 'Metformin', status: 'current' as const, dose_mg: 1000, how_often: 'twice daily', timing: 'with meals', since: '2026-05-12', sources: [], conflicts: [] }
  const { rerender } = render(<MemoryRouter><MedicineCard medicine={m} /></MemoryRouter>)
  expect(screen.getByText('twice daily, with meals')).toBeInTheDocument()
  expect(screen.queryByText(/One paper disagrees/)).toBeNull()
  const other = { document_id: 7, title: 'Discharge summary', date: '2026-07-19', quote: 'Metformin 500 mg', origin: 'document' as const, dose_mg: 500 }
  rerender(<MemoryRouter><MedicineCard medicine={{ ...m, dose_mg: null, conflicts: [other] }} /></MemoryRouter>)
  expect(screen.getByText('No dose written')).toBeInTheDocument()
  expect(screen.getByText(/One paper disagrees/).closest('details')).toHaveTextContent('says 500 mg')
})

test('what to do before a visit keeps the paper’s own words, one sentence a line', () => {
  expect(points('Next visit 2027-02-09, with a fasting blood test. Water is\nallowed. Ask Dr. B. Sample.\nSeen by: Dr. A. Sample, General Medicine'))
    .toEqual(['Next visit 9 February 2027, with a fasting blood test.', 'Water is allowed.', 'Ask Dr. B. Sample.'])
  expect(points('• Return old strips\nto the pharmacy.\n• Bring all medicines.')).toEqual(['Return old strips to the pharmacy.', 'Bring all medicines.'])
})

test('a long list of papers starts short, and one press shows the rest', async () => {
  vi.stubGlobal('fetch', () => reply(200, [1, 2, 3, 4, 5].map((n) => ({ document_id: n, title: `Paper ${n}`, date: '2026-05-12', origin: 'document', medicines: [], also: '', quotes: [] }))))
  show(<PaperMedicines />)
  const more = await screen.findByRole('button', { name: 'Show all 5 papers' })
  expect(screen.queryByText('Paper 5')).toBeNull()
  fireEvent.click(more)
  expect(screen.getByText('Paper 5')).toBeInTheDocument()
})

test('results go from the first test to the latest, and say where each comes from when papers differ', async () => {
  const from = { document_id: 1, title: 'Lab report', quote: 'q' }
  const reading = (date: string, value: string, origin: string) => ({ date, value, source: { ...from, date, origin } })
  vi.stubGlobal('fetch', () => reply(200, { assessment: null, tests: [{ test: 'HbA1c', unit: '%', readings: [reading('2026-02-10', '8.1', 'document'), reading('2026-11-10', '6.8', 'added')] }] }))
  show(<ResultsPage />)
  const card = (await screen.findByRole('heading', { name: 'HbA1c %' })).closest('section')!
  const readings = within(card).getAllByRole('listitem')
  expect(readings.map((li) => li.textContent)).toEqual(['10 FebFrom your documents', '10 NovAdded by you'])
  expect(within(card).getByRole('link', { name: '10 November 2026: 6.8 %. Open the paper' })).toBeInTheDocument()
  expect(screen.getByText('February to November 2026')).toBeInTheDocument()
  expect([...card.querySelectorAll('.chart text')].map((t) => t.textContent)).toEqual(['8.1', 'Feb', '6.8', 'Nov'])
})

test('the chart writes every result, and names the year when papers cover more than one', () => {
  const readings = [['2025-01-15', '9'], ['2026-02-10', '8.1'], ['2026-05-12', '7.2']].map(([date, value]) => ({ date, value, source: { document_id: 1, title: 'Lab', date, quote: 'q', origin: 'document' as const } }))
  const { container } = show(<Chart test={{ test: 'HbA1c', unit: '%', readings }} />)
  expect([...container.querySelectorAll('text')].map((t) => t.textContent)).toEqual(['9', 'Jan 2025', '8.1', 'Feb 2026', '7.2', 'May 2026'])
})

test('a box on the sign-in card signs her in and opens that page', async () => {
  vi.stubGlobal('scrollTo', () => {})
  vi.stubGlobal('fetch', () => reply(200, []))
  show(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Papers' }))
  expect(await screen.findByRole('heading', { name: 'My papers', level: 1 })).toBeInTheDocument()
})

vi.mock('./features/strips/shrink', () => ({ shrink: async (file: File) => file }))

test('a picture of a strip is compared only after she confirms the words', async () => {
  URL.createObjectURL = () => 'blob:strip'
  URL.revokeObjectURL = () => {}
  const saved: unknown[] = []
  vi.stubGlobal('fetch', (url: string, options?: RequestInit) => {
    if (url.endsWith('/photo')) return reply(200, { name: 'Amlodipine', strength_mg: 5 })
    if (url.endsWith('/history')) { saved.push(JSON.parse(options!.body as string)); return reply(201, { id: 7 }) }
    if (url.endsWith('/strips')) return reply(200, saved.length ? [{ id: 7, name: 'Amlodipine', strength_mg: 5, verdict: 'stopped', message: 'Your records say this medicine was stopped.', record: null }] : [])
    return reply(200, [])
  })
  show(<AskPage />)
  fireEvent.change(await screen.findByLabelText('Choose a picture'), { target: { files: [new File(['x'], 'strip.jpg', { type: 'image/jpeg' })] } })
  expect(screen.getByText('Looking at your picture')).toBeInTheDocument()
  const yes = await screen.findByRole('button', { name: 'Yes, check it' })
  expect(screen.getByText(/Amlodipine 5/)).toBeInTheDocument()
  expect(saved).toEqual([])
  fireEvent.click(yes)
  expect(await screen.findByText('Your records say this medicine was stopped.')).toBeInTheDocument()
  expect(saved).toEqual([{ category: 'medicine', title: 'Amlodipine', strength_mg: 5, details: '' }])
})
