import { type DragEvent, useEffect, useState } from 'react'
import drawing from '../../assets/drawings/strip.svg'
import { api } from '../../shared/api'
import { errorText } from '../../shared/format'
import { Icon, type IconName } from '../../shared/Icon'
import { Roll } from '../../shared/Roll'
import { Thinking } from '../../shared/Thinking'
import type { Entry, EntryDraft } from '../../shared/types'
import { Notice } from '../../shared/ui'
import { Words } from '../../shared/Words'
import { EntryForm } from '../history/EntryForm'
import { shrink } from './shrink'
import { type Strip, StripCard } from './StripsPage'

type Read = { name: string; strength_mg: number | null }
type Step = 'start' | 'reading' | 'confirm' | 'fix' | 'done'

function PictureButton({ icon, name, isMain, isCamera, onChoose }: { icon: IconName; name: string; isMain?: boolean; isCamera?: boolean; onChoose: (file?: File) => void }) {
  return (
    <label className={`pill photo-button ${isMain ? '' : 'pill-light'} ${isCamera ? 'only-touch' : ''}`}>
      <Icon name={icon} /> {name}
      <input
        type="file" accept="image/*" capture={isCamera ? 'environment' : undefined}
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = '' // so the same picture can be chosen again
          onChoose(file)
        }}
      />
    </label>
  )
}

/**
 * A picture of a strip becomes a name and a strength. The AI can misread a blurry picture,
 * so she checks the words beside her picture before they are compared with her papers.
 */
export function PhotoCheck() {
  const [step, setStep] = useState<Step>('start')
  const [picture, setPicture] = useState('')
  const [read, setRead] = useState<Read>({ name: '', strength_mg: null })
  const [strip, setStrip] = useState<Strip>()
  const [problem, setProblem] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [isOver, setIsOver] = useState(false)

  useEffect(() => () => { if (picture) URL.revokeObjectURL(picture) }, [picture])

  async function choose(file: File | undefined) {
    if (!file) return
    setProblem('')
    setPicture('')
    setStep('reading')
    try {
      const small = await shrink(file).catch(() => { throw new Error('I can’t open this picture. Please try a JPG or PNG.') })
      setPicture(URL.createObjectURL(small))
      const form = new FormData()
      form.append('file', small, 'strip.jpg')
      setRead(await api<Read>('/medicines/photo', 'POST', form))
      setStep('confirm')
    } catch (failure) {
      setProblem(errorText(failure))
      setStep('start')
    }
  }

  async function confirm(draft: EntryDraft) {
    // The same strip twice is still one strip.
    const isSame = (s: Strip) => s.name.toLowerCase() === draft.title.trim().toLowerCase() && s.strength_mg === draft.strength_mg
    const find = async () => (await api<Strip[]>('/medicines/strips')).find(isSame)
    let found = await find()
    if (!found) {
      await api<Entry>('/history', 'POST', draft)
      found = await find()
    }
    setStrip(found)
    setStep('done')
  }

  const draft: EntryDraft = { category: 'medicine', title: read.name, strength_mg: read.strength_mg, details: '' }

  async function yes() {
    setIsSaving(true)
    setProblem('')
    try {
      await confirm(draft)
    } catch (failure) {
      setProblem(errorText(failure))
    }
    setIsSaving(false)
  }

  function drop(event: DragEvent) {
    event.preventDefault() // or the browser would open the picture instead of this page
    setIsOver(false)
    if (step !== 'reading') void choose(event.dataTransfer.files[0])
  }

  const isStart = step === 'start'
  const buttons = (
    <div className="row">
      <PictureButton icon="camera" name="Take a photo" isMain={isStart} isCamera onChoose={choose} />
      <PictureButton icon="picture" name={isStart ? 'Choose a picture' : 'Use another picture'} isMain={isStart} onChoose={choose} />
    </div>
  )

  return (
    <section
      className={`photo-check ${isStart ? 'is-start' : ''} ${isOver ? 'is-over' : ''}`} aria-labelledby="which"
      onDragOver={(event) => { event.preventDefault(); setIsOver(true) }} onDragLeave={() => setIsOver(false)} onDrop={drop}
    >
      <div className={step === 'reading' ? 'photo-frame is-reading' : 'photo-frame'}>
        {picture && !isStart ? <img src={picture} alt="The strip you chose" /> : <><img className="photo-drawing" src={drawing} alt="" />{isStart && <p className="no-touch">Or drop a picture here</p>}</>}
      </div>
      <div className="photo-words">
        <h2 id="which">Which medicine is this?</h2>
        {isStart && (
          <>
            <p className="photo-lead">Show me a picture of the strip. I’ll look for it in your papers.</p>
            {problem && <Notice tone="error">{problem}</Notice>}
            {buttons}
            <p className="quiet">Show the side with the name. The picture is not kept.</p>
          </>
        )}
        {step === 'reading' && <Thinking first="Looking at your picture" then="Almost there. I am reading the name" />}
        {step === 'confirm' && (
          <>
            <div className="answer" role="status">
              <p><Words>I think the strip says:</Words></p>
              <strong className="figure"><Words after={5}>{`${read.name}${read.strength_mg ? ` ${read.strength_mg} mg` : ''}`}</Words></strong>
              <p><Words after={8}>{read.strength_mg ? 'I can make mistakes. Do the name and number match your strip?' : 'I can’t see the strength. Is the name right?'}</Words></p>
            </div>
            {problem && <Notice tone="error">{problem}</Notice>}
            <div className="row">
              {read.strength_mg && <button className="primary" onClick={yes} disabled={isSaving}><Roll>Yes, check it</Roll></button>}
              <button onClick={() => setStep('fix')} disabled={isSaving}>{read.strength_mg ? 'No, let me fix it' : 'Add the strength'}</button>
            </div>
            {buttons}
          </>
        )}
        {step === 'fix' && (
          <EntryForm category="medicine" entry={{ ...draft, id: 0 }} onSave={confirm} onCancel={() => setStep('confirm')} />
        )}
        {step === 'done' && (
          <>
            {strip && <StripCard strip={strip} isNew onChange={() => setStep('start')} />}
            {buttons}
          </>
        )}
      </div>
    </section>
  )
}
