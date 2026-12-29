import type { IconName } from './Icon'

/** Where she can go, on her home page and in the menu at the side. Medicines and the next visit are in the header. */
export const PLACES: { to: string; icon: IconName; name: string }[] = [
  { to: '/ask', icon: 'chat', name: 'Ask a question' },
  { to: '/papers', icon: 'paper', name: 'My papers' },
  { to: '/today', icon: 'heart', name: 'How are you today?' },
  { to: '/letter', icon: 'letter', name: 'Letter to my daughter' },
  { to: '/card', icon: 'shield', name: 'My health card' },
  { to: '/history', icon: 'pencil', name: 'My history' },
  { to: '/visit/sheet', icon: 'print', name: 'Page for my doctor' },
]
