import { type FormEvent, useState } from 'react'
import { Roll } from '../../shared/Roll'
import { errorText } from '../../shared/format'
import type { Category, Entry, EntryDraft } from '../../shared/types'
import { Notice } from '../../shared/ui'

const TITLE_LABEL: Record<Category, string> = {
  illness: 'What was the illness?',
  allergy: 'What are you allergic to?',
  medicine: 'Name on the strip',
  family: 'Who, and what did they have?',
  symptom: 'What did you feel?',
  habit: 'What is the habit?',
}

type Props = {
  category: Category
  entry?: Entry
  onSave: (draft: EntryDraft) => Promise<void>
  onCancel: () => void
}

export function EntryForm({ category, entry, onSave, onCancel }: Props) {
  const [title, setTitle] = useState(entry?.title ?? '')
  const [strength, setStrength] = useState(entry?.strength_mg?.toString() ?? '')
  const [details, setDetails] = useState(entry?.details ?? '')
  const [error, setError] = useState('')
  const [isSaving, setIsSaving] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setIsSaving(true)
    setError('')
    try {
      await onSave({
        category,
        title,
        details,
        strength_mg: category === 'medicine' && strength ? Number(strength) : null,
      })
    } catch (problem) {
      setError(errorText(problem))
      setIsSaving(false)
    }
  }

  return (
    <form className="card form" onSubmit={submit}>
      <label>
        {TITLE_LABEL[category]}
        <input required autoFocus maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      {category === 'medicine' && (
        <label>
          Strength in mg <small>The number beside the name, such as 500</small>
          <input
            type="number" inputMode="decimal" min="0.01" max="5000" step="any"
            value={strength} onChange={(e) => setStrength(e.target.value)}
          />
        </label>
      )}
      <label>
        Anything else? <small>You can leave this empty</small>
        <textarea rows={2} maxLength={1000} value={details} onChange={(e) => setDetails(e.target.value)} />
      </label>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="row">
        <button className="primary" disabled={isSaving}><Roll>{isSaving ? 'Saving…' : 'Save'}</Roll></button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}
