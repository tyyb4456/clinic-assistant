import { useAuth } from '@clerk/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import {
  adminApi,
  withToken,
  type AdminDocument,
  type ClinicSettingsUpdate,
  type EvalRun,
  type UnansweredStatus,
  type UploadInput,
} from '../api/admin'

/** How often the document list refreshes while a document is still being processed. */
export const PROCESSING_POLL_MS = 2000

const IN_PROGRESS = new Set(['pending', 'processing'])

export function isInProgress(doc: AdminDocument) {
  return IN_PROGRESS.has(doc.status)
}

/**
 * The authed fetch and the cache key prefix. Every key includes the active organization,
 * so switching clinics never shows the previous clinic's cached data.
 */
function useAdminContext() {
  const { getToken, orgId } = useAuth()
  const fetcher = useMemo(() => withToken(() => getToken()), [getToken])
  return { fetcher, scope: ['admin', orgId ?? 'none'] as const, enabled: Boolean(orgId) }
}

export function useMe() {
  const { fetcher, scope, enabled } = useAdminContext()
  return useQuery({ queryKey: [...scope, 'me'], queryFn: () => adminApi.me(fetcher), enabled })
}

export function useDocuments() {
  const { fetcher, scope, enabled } = useAdminContext()
  return useQuery({
    queryKey: [...scope, 'documents'],
    queryFn: () => adminApi.documents(fetcher),
    enabled,
    // Poll only while something is being processed; stops by itself once all are done
    refetchInterval: (query) => (query.state.data?.some(isInProgress) ? PROCESSING_POLL_MS : false),
  })
}

function useDocumentMutation<V, R>(run: (fetcher: ReturnType<typeof withToken>, vars: V) => Promise<R>) {
  const { fetcher, scope } = useAdminContext()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (vars: V) => run(fetcher, vars),
    onSettled: () => client.invalidateQueries({ queryKey: [...scope, 'documents'] }),
  })
}

export function useUploadDocument() {
  return useDocumentMutation((f, input: UploadInput) => adminApi.upload(f, input))
}

export function useReplaceDocument() {
  return useDocumentMutation((f, { id, ...input }: UploadInput & { id: string }) => adminApi.replace(f, id, input))
}

export function useRetryDocument() {
  return useDocumentMutation((f, id: string) => adminApi.retry(f, id))
}

export function useDeleteDocument() {
  return useDocumentMutation((f, id: string) => adminApi.remove(f, id))
}

export function useUnanswered(status: UnansweredStatus) {
  const { fetcher, scope, enabled } = useAdminContext()
  return useQuery({
    queryKey: [...scope, 'unanswered', status],
    queryFn: () => adminApi.unanswered(fetcher, status),
    enabled,
  })
}

export function useSetUnansweredStatus() {
  const { fetcher, scope } = useAdminContext()
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string; status: UnansweredStatus; resolved_by_document_id?: string | null }) =>
      adminApi.setUnansweredStatus(fetcher, id, body),
    onSettled: () => client.invalidateQueries({ queryKey: [...scope, 'unanswered'] }),
  })
}

export function useClinicSettings() {
  const { fetcher, scope, enabled } = useAdminContext()
  return useQuery({ queryKey: [...scope, 'clinic'], queryFn: () => adminApi.clinic(fetcher), enabled })
}

export function useUpdateClinicSettings() {
  const { fetcher, scope } = useAdminContext()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: ClinicSettingsUpdate) => adminApi.updateClinic(fetcher, body),
    onSuccess: (saved) => client.setQueryData([...scope, 'clinic'], saved),
  })
}

/** How often an eval run that is still going refreshes (runs are started from the command line). */
export const RUNNING_EVAL_POLL_MS = 5000
const RUNNING_EVAL_MAX_AGE_MS = 2 * 60 * 60 * 1000

/** Unfinished and recent: probably still running. An old unfinished run was stopped. */
export function isEvalRunning(run: Pick<EvalRun, 'finished_at' | 'started_at'>) {
  return !run.finished_at && Date.now() - new Date(run.started_at).getTime() < RUNNING_EVAL_MAX_AGE_MS
}

export function useEvalRuns() {
  const { fetcher, scope, enabled } = useAdminContext()
  return useQuery({
    queryKey: [...scope, 'evals'],
    queryFn: () => adminApi.evalRuns(fetcher),
    enabled,
    refetchInterval: (query) => (query.state.data?.some(isEvalRunning) ? RUNNING_EVAL_POLL_MS : false),
  })
}

/** One run with every result. Refreshes while it is still running. */
export function useEvalRun(id: string | null) {
  const { fetcher, scope, enabled } = useAdminContext()
  return useQuery({
    queryKey: [...scope, 'evals', id],
    queryFn: () => adminApi.evalRun(fetcher, id!),
    enabled: enabled && Boolean(id),
    refetchInterval: (query) => (query.state.data && isEvalRunning(query.state.data) ? RUNNING_EVAL_POLL_MS : false),
  })
}

export function useDeleteEvalRun() {
  const { fetcher, scope } = useAdminContext()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => adminApi.deleteEvalRun(fetcher, id),
    onSettled: () => client.invalidateQueries({ queryKey: [...scope, 'evals'] }),
  })
}
