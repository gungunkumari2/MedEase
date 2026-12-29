import { useCallback, useEffect, useState } from 'react'
import { api } from './api'
import { errorText } from './format'

/** Loads one address, and loads it again when `reload` is called. */
export function useLoad<T>(path: string) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState('')
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let isCurrent = true
    api<T>(path)
      .then((value) => {
        if (!isCurrent) return
        setData(value)
        setError('')
      })
      .catch((problem) => isCurrent && setError(errorText(problem)))
    return () => {
      isCurrent = false
    }
  }, [path, version])

  const reload = useCallback(() => setVersion((v) => v + 1), [])
  return { data, error, reload }
}
