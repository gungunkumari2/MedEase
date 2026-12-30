export type Verdict =
  | 'matches' | 'different_strength' | 'stopped' | 'finished'
  | 'needs_strength' | 'no_dose' | 'similar_name' | 'not_found'

export const LABEL: Record<Verdict, { mark: string; text: string; tone: string }> = {
  matches: { mark: '✓', text: 'Matches your record', tone: 'good' },
  different_strength: { mark: '!', text: 'Different strength', tone: 'ask' },
  stopped: { mark: '✕', text: 'Stopped', tone: 'old' },
  finished: { mark: '✕', text: 'Course finished', tone: 'old' },
  needs_strength: { mark: '?', text: 'Strength needed', tone: 'ask' },
  no_dose: { mark: '?', text: 'No dose in your records', tone: 'ask' },
  similar_name: { mark: '?', text: 'Check the name', tone: 'ask' },
  not_found: { mark: '?', text: 'Not in your records', tone: 'ask' },
}
