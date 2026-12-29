export type Origin = 'document' | 'added' | 'history' | 'checked'

export type Quote = {
  document_id: number
  title: string
  date: string
  quote: string
  origin: Origin
}

export type Passage = {
  document_id: number | null
  title: string
  date: string | null
  heading: string
  text: string
  origin: Origin
  /** Exact words from the passage that the answer rests on. */
  quotes?: string[]
}

export type Medicine = {
  medicine: string
  status: 'current' | 'stopped' | 'finished'
  dose_mg: number | null
  how_often: string
  timing: string
  since: string
  sources: Quote[]
  conflicts: (Quote & { dose_mg: number })[]
}

export type Category = 'illness' | 'allergy' | 'medicine' | 'family' | 'symptom' | 'habit'

export type Entry = {
  id: number
  category: Category
  title: string
  details: string
  strength_mg: number | null
}

export type EntryDraft = Omit<Entry, 'id'>
