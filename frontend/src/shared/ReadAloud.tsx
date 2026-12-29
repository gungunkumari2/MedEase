import { useEffect, useRef, useState } from 'react'
import { api } from './api'
import { Icon } from './Icon'
import { parts } from './parts'

// Indian English voices of women on Mac, iPhone and Windows, best first.
const KIND_VOICES = ['tara', 'isha', 'veena', 'heera', 'neerja']
const MEN = /rishi|aman|neel|ravi|prabhat/i

/**
 * An Indian woman's voice when there is one, as Maya is used to hearing.
 * Only a voice that is on this device: some browsers send the text of other voices online.
 */
function localVoice() {
  const voices = window.speechSynthesis?.getVoices().filter((v) => v.localService && v.lang.startsWith('en')) ?? []
  const indian = voices.filter((v) => /^en[-_]IN/i.test(v.lang) && !MEN.test(v.name))
  // "Tara (Enhanced)" sounds more natural than "Tara", when she has it.
  const best = (name: string) => {
    const found = indian.filter((v) => v.name.toLowerCase().includes(name))
    return found.find((v) => /enhanced|premium/i.test(v.name)) ?? found[0]
  }
  const woman = voices.find((v) => /samantha|karen|moira|zira|hazel|female/i.test(v.name))
  return KIND_VOICES.map(best).find(Boolean) ?? indian[0] ?? woman ?? voices.find((v) => v.default) ?? voices[0]
}

/** Stops whatever is being read, so two answers never speak at once. */
let stopReading = () => {}

/** The laptop makes the sound of one part. */
async function makeSound(text: string) {
  const sound = await fetch('/api/v1/voice', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }),
  })
  if (!sound.ok) throw new Error('no voice')
  return sound.blob()
}

/** First parts are made ahead one at a time, so a page with many buttons does not slow the laptop. */
let queue: Promise<unknown> = Promise.resolve()

/** Read by the laptop's own Indian voice when it has one, and by the browser's voice when not. */
export function ReadAloud({ text }: { text: string }) {
  const [voice, setVoice] = useState(localVoice)
  const [hasLaptopVoice, setHasLaptopVoice] = useState(false)
  const [isReading, setIsReading] = useState(false)
  const stop = useRef(() => {})
  const first = useRef<Promise<Blob>>(undefined)

  useEffect(() => {
    api<{ ready: boolean }>('/voice').then((v) => setHasLaptopVoice(v.ready === true), () => {})
    const speech = window.speechSynthesis
    const update = () => setVoice(localVoice()) // browsers list their voices a moment late
    speech?.addEventListener?.('voiceschanged', update)
    return () => {
      speech?.removeEventListener?.('voiceschanged', update)
      stop.current()
    }
  }, [])

  // The first part is ready before she presses, so the voice starts at once.
  useEffect(() => {
    first.current = undefined
    const [start] = parts(text)
    if (!hasLaptopVoice || !start) return
    let isWanted = true
    queue = queue.then(() => {
      if (isWanted && !first.current) return (first.current = makeSound(start))
    }).catch(() => { if (isWanted) first.current = undefined }) // pressing the button tries again
    return () => { isWanted = false }
  }, [text, hasLaptopVoice])

  async function read() {
    stopReading()
    const audio = new Audio()
    let isStopped = false
    let left = parts(text)
    const end = () => {
      if (isStopped) return
      isStopped = true
      audio.pause()
      if (audio.src) URL.revokeObjectURL(audio.src)
      window.speechSynthesis?.cancel()
      setIsReading(false)
    }
    stopReading = stop.current = end
    setIsReading(true)

    if (hasLaptopVoice && left[0]) {
      try {
        let sound = (first.current ??= makeSound(left[0]))
        while (left.length) {
          const blob = await sound
          if (isStopped) return
          if (left[1]) {
            sound = makeSound(left[1]) // made while this part plays
            sound.catch(() => {}) // seen when its turn comes
          }
          if (audio.src) URL.revokeObjectURL(audio.src)
          audio.src = URL.createObjectURL(blob)
          const isOver = new Promise((done, failed) => { audio.onended = done; audio.onerror = failed })
          await audio.play()
          await isOver
          left = left.slice(1)
          if (left.length) await new Promise((done) => setTimeout(done, 200)) // a short breath
          if (isStopped) return
        }
        return end()
      } catch {
        if (isStopped) return // she pressed Stop; otherwise the browser reads the rest below
        first.current = undefined
      }
    }
    if (!voice) return end()
    const speech = new SpeechSynthesisUtterance(left.join(''))
    speech.voice = voice
    speech.rate = 0.88 // slower and slightly higher: calm and friendly
    speech.pitch = 1.1
    speech.onend = speech.onerror = end
    window.speechSynthesis.speak(speech)
  }

  if (!voice && !hasLaptopVoice) return null
  return (
    <button className="small" onClick={isReading ? () => stop.current() : read}>
      <Icon name={isReading ? 'stop' : 'sound'} /> {isReading ? 'Stop reading' : 'Read it to me'}
    </button>
  )
}
