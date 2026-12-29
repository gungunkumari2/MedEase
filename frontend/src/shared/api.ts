export class ApiError extends Error {
  code: string

  constructor(code: string, message: string) {
    super(message)
    this.code = code
  }
}

/** Fired when the backend asks for the PIN, so the app can show the lock screen. */
export const PIN_NEEDED = 'portal:pin-needed'

export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const isForm = body instanceof FormData
  let response: Response
  try {
    response = await fetch(`/api/v1${path}`, {
      method,
      headers: body && !isForm ? { 'Content-Type': 'application/json' } : undefined,
      body: isForm ? body : body ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new ApiError('OFFLINE', 'I can’t open MedEase right now. Please check that it is still running.')
  }
  if (response.status === 204) return undefined as T
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    const error = data?.error ?? { code: 'UNKNOWN', message: 'Something went wrong. Please try again.' }
    if (error.code === 'PIN_NEEDED') window.dispatchEvent(new Event(PIN_NEEDED))
    throw new ApiError(error.code, error.message)
  }
  return data as T
}
