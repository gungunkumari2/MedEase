import { type FormEvent, useState } from 'react'
import { saveCalendar } from '../../shared/calendar'
import { Icon } from '../../shared/Icon'
import { Roll } from '../../shared/Roll'

/** She chooses the times. Her papers say "morning" or "with meals", so the app must not invent an hour. */
export function MedicineReminder() {
  const [times, setTimes] = useState(['', '', ''])
  const [isOpen, setIsOpen] = useState(false)
  const [isSaved, setIsSaved] = useState(false)
  const chosen = times.filter(Boolean)

  function submit(event: FormEvent) {
    event.preventDefault()
    saveCalendar(chosen.map((at) => ({ title: 'Open MedEase and look at your list for today', at })))
    setIsSaved(true)
  }

  return (
    <form className="fact" onSubmit={submit}>
      <h3 className="fact-name"><span className="tile-icon"><Icon name="clock" /></span>Remind me every day</h3>
      <p>Choose times that suit you. Your calendar will ring.</p>
      {isOpen ? (
        <>
          <div className="times">
            {['Morning', 'Midday', 'Night'].map((name, i) => (
              <label key={name}>
                {name}
                <input type="time" value={times[i]} onChange={(e) => { setIsSaved(false); setTimes(times.map((t, n) => (n === i ? e.target.value : t))) }} />
              </label>
            ))}
          </div>
          <p className="quiet">The reminder never names a medicine, so nobody else can read your health from it.</p>
          <button className="primary" disabled={chosen.length === 0}><Roll>Make my reminder</Roll></button>
          <p role="status">{isSaved && 'Saved as a file. Open “medease-reminder” to add it to your calendar.'}</p>
        </>
      ) : (
        // The key keeps this a different button from the one that saves, so one press cannot do both.
        <button key="open" type="button" className="primary" onClick={() => setIsOpen(true)}><Roll>Choose times</Roll></button>
      )}
    </form>
  )
}
