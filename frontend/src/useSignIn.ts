import { useCallback, useState } from 'react'

const KEY = 'medease-signed-in'

function saved(): boolean {
  try {
    return sessionStorage.getItem(KEY) === 'yes'
  } catch {
    return false // the browser blocks saved site data
  }
}

/**
 * A welcome step, not protection: there is one fictional patient and no password.
 * Kept for this browser tab only, so opening the app again starts at the sign-in screen.
 * Phone access over Wi-Fi is protected by the PIN, which the server checks.
 */
export function useSignIn() {
  const [isSignedIn, setIsSignedIn] = useState(saved)
  const remember = useCallback((value: boolean) => {
    setIsSignedIn(value)
    try {
      if (value) sessionStorage.setItem(KEY, 'yes')
      else sessionStorage.removeItem(KEY)
    } catch {
      // Blocked by the browser: it still works, but she signs in again next time.
    }
  }, [])
  return [isSignedIn, remember] as const
}
