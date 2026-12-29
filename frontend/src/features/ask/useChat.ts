import { createContext, useCallback, useContext, useRef, useState } from 'react'
import { api } from '../../shared/api'
import { errorText } from '../../shared/format'
import type { Passage } from '../../shared/types'

export type Answer = {
  kind: 'answer' | 'quotes' | 'not_known' | 'passages_only' | 'urgent' | 'guide'
  by?: 'records' | 'ai'
  answer: string
  /** The question as it was understood, with "it" replaced by the medicine she meant. */
  about?: string
  sources: Passage[]
  links?: { to: string; name: string }[]
}
export type Turn = { id: number; question: string; answer?: Answer; error?: string }

/** One conversation for the whole app, so it is still there when she changes page. Never saved. */
export function useChatState() {
  const [turns, setTurns] = useState<Turn[]>([])
  const isBusy = useRef(false)
  const previous = useRef('')
  const isWaiting = turns.length > 0 && !turns[turns.length - 1].answer && !turns[turns.length - 1].error

  const ask = useCallback(async (text: string) => {
    const question = text.trim()
    if (question.length < 2 || isBusy.current) return
    isBusy.current = true
    const id = Date.now()
    const finish = (result: Partial<Turn>) =>
      setTurns((all) => all.map((turn) => (turn.id === id ? { ...turn, ...result } : turn)))
    setTurns((all) => [...all, { id, question }])
    try {
      const answer = await api<Answer>('/ask', 'POST', { question, previous: previous.current })
      previous.current = answer.about ?? question
      finish({ answer })
    } catch (problem) {
      finish({ error: errorText(problem) })
    } finally {
      isBusy.current = false
    }
  }, [])

  const clear = useCallback(() => {
    previous.current = ''
    setTurns([])
  }, [])

  return { turns, isWaiting, ask, clear }
}

export const ChatContext = createContext<ReturnType<typeof useChatState> | null>(null)

export function useChat() {
  const chat = useContext(ChatContext)
  if (!chat) throw new Error('useChat needs the ChatContext from App')
  return chat
}
