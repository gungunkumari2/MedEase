import { useEffect, useState } from 'react'

const now = () => new Date().toDateString()

/** The day on this device. It changes at midnight, or when she comes back to a page left open. */
export function useDay() {
  const [day, setDay] = useState(now)
  useEffect(() => {
    const check = () => setDay(now())
    const timer = setInterval(check, 60_000)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [])
  return day
}
