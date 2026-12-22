import { API_URL, NGROK_HEADERS } from '../api/client'

export type DoctorCount = '1' | '2-5' | '6+'

export interface PilotRequest {
  clinicName: string
  name: string
  contact: string // email or WhatsApp number
  doctors: DoctorCount
  message?: string
}

/** Save a pilot request. Resolves only when the backend has stored it; throws so the form can offer a retry. */
export async function submitPilotRequest(data: PilotRequest): Promise<void> {
  const response = await fetch(`${API_URL}/pilot-requests`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...NGROK_HEADERS },
    body: JSON.stringify(data),
  })
  if (!response.ok) throw new Error(`Pilot request failed with status ${response.status}`)
}
