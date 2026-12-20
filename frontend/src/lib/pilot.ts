import { API_URL, NGROK_HEADERS } from '../api/client'

export type DoctorCount = '1' | '2-5' | '6+'

export interface PilotRequest {
  clinicName: string
  name: string
  contact: string // email or WhatsApp number
  doctors: DoctorCount
  message?: string
}

export interface PilotResult {
  /** true when no backend route exists yet and the request was only logged. */
  mocked: boolean
}

/**
 * TODO: add POST /pilot-requests to the backend (store the request, notify the team), then delete
 * the mock branch below. Backend routes have no /api prefix (they sit at API_URL/c/..., API_URL/admin/...),
 * so this follows them; change the path here if the route ends up elsewhere.
 */
const PILOT_ENDPOINT = `${API_URL}/pilot-requests`

/**
 * Send a pilot request. Resolves on success, throws on failure so the form can offer a retry.
 * While the endpoint does not exist (404/405), it logs the request and resolves with mocked: true.
 * A network failure is an error in production: nobody should be told "thanks" for a request that was
 * never received. In dev it is mocked too, so the form works without the backend running.
 */
export async function submitPilotRequest(data: PilotRequest): Promise<PilotResult> {
  let response: Response
  try {
    response = await fetch(PILOT_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...NGROK_HEADERS },
      body: JSON.stringify(data),
    })
  } catch (error) {
    if (!import.meta.env.DEV) throw error
    console.info('[pilot] Backend not reachable (dev). Request (mock):', data)
    return { mocked: true }
  }

  if (response.status === 404 || response.status === 405) {
    console.info('[pilot] No /pilot-requests endpoint yet. Request (mock):', data)
    return { mocked: true }
  }
  if (!response.ok) throw new Error(`Pilot request failed with status ${response.status}`)
  return { mocked: false }
}
