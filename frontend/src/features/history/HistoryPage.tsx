import { useState } from 'react'
import { api } from '../../shared/api'
import { errorText } from '../../shared/format'
import { Icon, type IconName } from '../../shared/Icon'
import type { Category, Entry, EntryDraft } from '../../shared/types'
import { Notice, PageHead, PageStatus } from '../../shared/ui'
import { useLoad } from '../../shared/useLoad'
import { EntryForm } from './EntryForm'

const GROUPS: { category: Category; icon: IconName; name: string; hint: string }[] = [
  { category: 'illness', icon: 'heart', name: 'Past illnesses', hint: 'Anything you were treated for before' },
  { category: 'allergy', icon: 'alert', name: 'Allergies', hint: 'Medicines, foods or anything else' },
  { category: 'medicine', icon: 'pill', name: 'Medicine strips at home', hint: 'Old and new. Each one is checked on My medicines' },
  { category: 'family', icon: 'home', name: 'Family history', hint: 'Illnesses your parents, brothers or sisters had' },
  { category: 'symptom', icon: 'pencil', name: 'Symptoms', hint: 'How you have been feeling, and since when' },
  { category: 'habit', icon: 'cup', name: 'Daily habits', hint: 'Tea, walking, sleep, food' },
]

type Editing = { category: Category; entry?: Entry } | null

export function HistoryPage() {
  const { data: entries, error, reload } = useLoad<Entry[]>('/history')
  const differences = useLoad<{ entry_id: number | null; message: string }[]>('/history/differences')
  const [editing, setEditing] = useState<Editing>(null)
  const [problem, setProblem] = useState('')

  function refresh() {
    setEditing(null)
    reload()
    differences.reload()
  }

  async function save(draft: EntryDraft) {
    if (editing?.entry) await api(`/history/${editing.entry.id}`, 'PUT', draft)
    else await api('/history', 'POST', draft)
    refresh()
  }

  async function remove(entry: Entry) {
    if (!window.confirm(`Remove “${entry.title}” from your history?`)) return
    try {
      await api(`/history/${entry.id}`, 'DELETE')
      refresh()
    } catch (failure) {
      setProblem(errorText(failure))
    }
  }

  if (!entries) return <PageStatus error={error} />

  return (
    <>
      <PageHead title="My history">Write what you know, in your own words. You can change it any time.</PageHead>
      {problem && <Notice tone="error">{problem}</Notice>}
      {differences.data?.map((d) => <Notice key={d.message} tone="warn">{d.message}</Notice>)}
      <div className="facts history">
      {GROUPS.map(({ category, icon, name, hint }) => (
        <section className="fact" key={category} aria-label={name}>
          <h2 className="fact-name"><span className="tile-icon"><Icon name={icon} /></span>{name}</h2>
          <p>{hint}</p>
          {entries.filter((e) => e.category === category).map((entry) =>
            editing?.entry?.id === entry.id ? (
              <EntryForm key={entry.id} category={category} entry={entry} onSave={save} onCancel={() => setEditing(null)} />
            ) : (
              <div className="entry" key={entry.id}>
                <p>
                  <strong>{entry.title}{entry.strength_mg ? ` ${entry.strength_mg} mg` : ''}</strong>
                  {entry.details && <span>{entry.details}</span>}
                </p>
                <button className="plain" onClick={() => setEditing({ category, entry })} aria-label={`Edit ${entry.title}`}>Edit</button>
                <button className="plain" onClick={() => remove(entry)} aria-label={`Remove ${entry.title}`}>Remove</button>
              </div>
            ),
          )}
          {editing && !editing.entry && editing.category === category ? (
            <EntryForm category={category} onSave={save} onCancel={() => setEditing(null)} />
          ) : (
            <button className="add" onClick={() => setEditing({ category })} aria-label={`Add to ${name}`}>+ Add</button>
          )}
        </section>
      ))}
      </div>
    </>
  )
}
