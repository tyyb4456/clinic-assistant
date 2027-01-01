export const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:8000').replace(/\/$/, '')

/** Free ngrok serves an HTML warning page to browser requests unless this header is sent. */
export const NGROK_HEADERS: Record<string, string> = API_URL.includes('.ngrok')
  ? { 'ngrok-skip-browser-warning': 'true' }
  : {}

export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** Small fetch wrapper: JSON in, JSON out, throws ApiError on non-2xx responses. */
export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers({ ...NGROK_HEADERS, ...(init.headers as Record<string, string>) })
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const response = await fetch(`${API_URL}${path}`, { ...init, headers })
  if (!response.ok) throw await toApiError(response)
  return (await response.json().catch(() => null)) as T
}

/** Like apiFetch, for a file. */
export async function apiFetchBlob(path: string, init: RequestInit = {}): Promise<Blob> {
  const headers = new Headers({ ...NGROK_HEADERS, ...(init.headers as Record<string, string>) })
  const response = await fetch(`${API_URL}${path}`, { ...init, headers })
  if (!response.ok) throw await toApiError(response)
  return response.blob()
}

async function toApiError(response: Response): Promise<ApiError> {
  const body = await response.json().catch(() => null)
  return new ApiError(response.status, errorMessage(body?.detail) ?? `Request failed with status ${response.status}`)
}

/** FastAPI sends `detail` as a string, or as a list of validation errors ({msg, loc}). */
function errorMessage(detail: unknown): string | null {
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    const messages = detail
      .map((item) => (typeof item?.msg === 'string' ? item.msg.replace(/^Value error, /, '') : null))
      .filter(Boolean)
    if (messages.length) return messages.join('. ')
  }
  return detail == null ? null : JSON.stringify(detail)
}
