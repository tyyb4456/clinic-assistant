import { apiFetch } from './client'

export type HealthResponse = {
  status: 'ok' | 'degraded'
  db: 'ok' | 'error'
}

export const getHealth = () => apiFetch<HealthResponse>('/health')
