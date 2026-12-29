import { type FormEvent, useState } from 'react'
import logo from './assets/logo/logo.png'
import { Roll } from './shared/Roll'
import { api } from './shared/api'
import { errorText } from './shared/format'
import { Notice, PageHead } from './shared/ui'

export function PinPage({ onUnlock }: { onUnlock: () => void }) {
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')

  async function submit(event: FormEvent) {
    event.preventDefault()
    try {
      await api('/unlock', 'POST', { pin })
      onUnlock()
    } catch (problem) {
      setError(errorText(problem))
      setPin('')
    }
  }

  return (
    <main className="page narrow">
      <img className="brand" src={logo} alt="MedEase" width="760" height="175" />
      <PageHead title="Enter your PIN" isStart>It keeps your health papers private on this Wi-Fi.</PageHead>
      <form className="card form" onSubmit={submit}>
        <label>
          PIN
          <input type="password" inputMode="numeric" autoComplete="off" required autoFocus value={pin} onChange={(e) => setPin(e.target.value)} />
        </label>
        {error && <Notice tone="error">{error}</Notice>}
        <button className="primary"><Roll>Open</Roll></button>
      </form>
    </main>
  )
}
