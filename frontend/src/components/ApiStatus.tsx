import { useEffect, useState } from 'react'
import { getHealth } from '../api/health'

type Status = 'checking' | 'ok' | 'degraded' | 'offline'

const LABELS: Record<Status, string> = {
  checking: 'Checking API…',
  ok: 'API and database connected',
  degraded: 'API up, database unreachable',
  offline: 'API unreachable',
}

const DOT: Record<Status, string> = {
  checking: 'bg-gray-400',
  ok: 'bg-emerald-500',
  degraded: 'bg-amber-500',
  offline: 'bg-red-500',
}

/** Temporary Phase 0 helper: shows whether the frontend can reach the backend. */
export function ApiStatus() {
  const [status, setStatus] = useState<Status>('checking')

  useEffect(() => {
    getHealth()
      .then((health) => setStatus(health.status))
      .catch(() => setStatus('offline'))
  }, [])

  return (
    <p className="inline-flex items-center gap-2 text-sm text-gray-600" role="status">
      <span className={`size-2 rounded-full ${DOT[status]}`} aria-hidden="true" />
      {LABELS[status]}
    </p>
  )
}
