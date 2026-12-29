import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ChatContext, useChatState } from '../ask/useChat'
import { LetterPage } from './LetterPage'

const source = { document_id: 7, title: 'Discharge summary', date: '2026-07-19', quote: 'Metformin 500 mg twice daily', origin: 'document' }

function Page({ children }: { children: React.ReactNode }) {
  return <ChatContext value={useChatState()}>{children}</ChatContext>
}
function show(ui: React.ReactNode, replies: Record<string, unknown>) {
  const calls: { path: string; body?: string }[] = []
  vi.stubGlobal('fetch', (url: string, options?: RequestInit) => {
    const path = url.replace('/api/v1', '')
    calls.push({ path, body: options?.body as string })
    return Promise.resolve(new Response(JSON.stringify(replies[path] ?? {}), { status: 200 }))
  })
  return { calls, ...render(<MemoryRouter><Page>{ui}</Page></MemoryRouter>) }
}

afterEach(() => {
  vi.unstubAllGlobals()
  sessionStorage.clear()
})

const topics = [
  { key: 'visit', name: 'My next visit', text: 'My next visit is in February.', sources: [source], note: '' },
  { key: 'hospital', name: 'My hospital stay', text: 'In July I was in hospital.', sources: [source], note: 'She may not know.' },
]

test('the letter holds only what she ticks, and is still there when she comes back', async () => {
  const { unmount } = show(<LetterPage />, { '/story/letter': topics })
  const letter = () => within(screen.getByRole('article', { name: 'Your letter' }))
  expect(await screen.findByText('My next visit is in February.')).toBeInTheDocument()
  expect(letter().queryByText('In July I was in hospital.')).toBeNull()
  fireEvent.click(screen.getByRole('checkbox', { name: /My hospital stay/ }))
  fireEvent.click(screen.getByRole('checkbox', { name: 'My next visit' }))
  fireEvent.change(screen.getByLabelText('Her name'), { target: { value: 'Asha' } })
  unmount()

  show(<LetterPage />, { '/story/letter': topics })
  expect(await screen.findByText('Dear Asha,')).toBeInTheDocument()
  expect(letter().getByText('In July I was in hospital.')).toBeInTheDocument()
  expect(letter().queryByText('My next visit is in February.')).toBeNull()
})

test('Share hands the letter to the share menu, and closing the menu is not an error', async () => {
  const menu = vi.fn().mockRejectedValue(new DOMException('closed', 'AbortError'))
  Object.defineProperty(navigator, 'share', { value: menu, configurable: true })
  show(<LetterPage />, { '/story/letter': topics })
  expect(await screen.findByText('My next visit is in February.')).toBeInTheDocument()
  expect(screen.queryByText(/copy/i)).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Share' }))
  const { text } = menu.mock.calls[0][0]
  expect(text).toContain('My next visit is in February.')
  expect(text).not.toContain('In July I was in hospital.') // not ticked, so never shared
  await Promise.resolve()
  expect(screen.queryByText(/did not open/)).toBeNull()
  Reflect.deleteProperty(navigator, 'share')
})

test('a question her papers cannot answer goes to the visit list, never into the letter as a fact', async () => {
  const { calls } = show(<LetterPage />, {
    '/story/letter': topics,
    '/ask': { kind: 'not_known', answer: 'Your records don’t say.', sources: [] },
  })
  fireEvent.change(await screen.findByLabelText(/Write it as your own question/), { target: { value: 'Will I get better?' } })
  fireEvent.click(screen.getByRole('button', { name: /Look in my papers/ }))
  const button = await screen.findByRole('button', { name: 'Say I will ask my doctor' })
  expect(screen.queryByRole('button', { name: 'Add this to my letter' })).toBeNull()
  fireEvent.click(button)
  expect(await screen.findByText(/I don’t know yet. I will ask my doctor/)).toBeInTheDocument()
  expect(calls).toContainEqual({ path: '/visit/questions', body: '{"text":"Will I get better?"}' })
})
