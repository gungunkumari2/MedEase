import type { IconName } from '../../shared/Icon'

/** Ready questions, so she can ask without typing. Most are answered at once, without the AI. */
export const TOPICS: { name: string; icon: IconName; questions: string[] }[] = [
  {
    name: 'My medicines', icon: 'pill',
    questions: ['Which medicines am I on now?', 'Why was amlodipine stopped?', 'What should I do with my old strips?', 'What am I allergic to?'],
  },
  {
    name: 'My results', icon: 'chart',
    questions: ['Is my sugar getting better?', 'Is my cholesterol okay?', 'Has my blood pressure come down?', 'What does HbA1c mean?'],
  },
  {
    name: 'My next visit', icon: 'calendar',
    questions: ['When is my next visit?', 'What must I do before my blood test?', 'I want to print a page for my doctor'],
  },
  {
    name: 'My week', icon: 'heart',
    questions: ['How have I been this week?', 'What should I tell my daughter?'],
  },
  {
    name: 'Website help', icon: 'home',
    questions: ['Show me around', 'How do I check an old strip?', 'How do I add a paper?'],
  },
]
