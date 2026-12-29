import { type ChangeEvent, type FormEvent, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, ApiError } from '../../shared/api'
import { errorText, formatDate } from '../../shared/format'
import { Icon, type IconName } from '../../shared/Icon'
import { Notice, OriginTag, PageHead, PageStatus } from '../../shared/ui'
import { useLoad } from '../../shared/useLoad'

export type PaperSummary = {
  id: number
  title: string
  place: string
  date: string
  added_by_maya: boolean
}

// Only a picture to help her find a paper. Any other title gets the plain paper.
const ICONS: [RegExp, IconName][] = [
  [/lab/i, 'chart'], [/prescription/i, 'pill'], [/discharge/i, 'bed'], [/eye/i, 'eye'], [/vaccin/i, 'shield'], [/leaflet/i, 'help'],
]
const iconFor = (title: string) => ICONS.find(([word]) => word.test(title))?.[1] ?? 'paper'

function Upload() {
  const navigate = useNavigate()
  const [file, setFile] = useState<File | null>(null)
  const [problem, setProblem] = useState<ApiError | null>(null)
  const [paperDate, setPaperDate] = useState('')
  const [isNameOk, setIsNameOk] = useState(false)
  const [isBusy, setIsBusy] = useState(false)

  async function send(chosen: File, nameOk: boolean) {
    setIsBusy(true)
    setProblem(null)
    const form = new FormData()
    form.append('file', chosen)
    form.append('name_ok', String(nameOk))
    if (paperDate) form.append('paper_date', paperDate)
    try {
      const paper = await api<PaperSummary>('/documents', 'POST', form)
      navigate(`/papers/${paper.id}`, { state: { isNew: true } })
    } catch (failure) {
      setProblem(failure instanceof ApiError ? failure : new ApiError('UNKNOWN', errorText(failure)))
      setIsBusy(false)
    }
  }

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const chosen = event.target.files?.[0]
    event.target.value = '' // so the same file can be chosen again
    if (!chosen) return
    setFile(chosen)
    setIsNameOk(false)
    setPaperDate('')
    void send(chosen, false)
  }

  function submitDate(event: FormEvent) {
    event.preventDefault()
    if (file) void send(file, isNameOk)
  }

  return (
    <div className="upload">
      <label className="file-button">
        {isBusy ? 'Reading your paper…' : '+ Add a new paper (PDF)'}
        <input type="file" accept="application/pdf,.pdf" onChange={choose} disabled={isBusy} />
      </label>
      {problem && (
        <Notice tone={problem.code === 'NAME_CHECK' || problem.code === 'DATE_NEEDED' ? 'warn' : 'error'}>
          <p>{problem.message}</p>
          {problem.code === 'NAME_CHECK' && file && (
            <div className="row">
              <button onClick={() => { setIsNameOk(true); void send(file, true) }}>Yes, it’s mine</button>
              <button onClick={() => setProblem(null)}>No, leave it out</button>
            </div>
          )}
          {problem.code === 'DATE_NEEDED' && (
            <form className="row" onSubmit={submitDate}>
              <input type="date" required aria-label="Date on the paper" value={paperDate} onChange={(e) => setPaperDate(e.target.value)} />
              <button>Save</button>
            </form>
          )}
        </Notice>
      )}
    </div>
  )
}

export function DocumentsPage() {
  const { data, error } = useLoad<PaperSummary[]>('/documents')
  if (!data) return <PageStatus error={error} />
  return (
    <>
      <PageHead title="My papers">All your health papers, newest first.</PageHead>
      <Upload />
      <ul className="papers">
        {data.map((d) => (
          <li key={d.id}>
            <Link className="card link-card" to={`/papers/${d.id}`}>
              <span className="tile-icon"><Icon name={iconFor(d.title)} /></span>
              <span>
                <strong>{d.title}</strong>
                <small>{formatDate(d.date)}</small>
                <small>{d.place}</small>
                {d.added_by_maya && <OriginTag origin="added" />}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}
