import { useState } from 'react'
import { EVAL_CATEGORIES, LANGUAGES, type EvalRun } from '../../api/admin'
import { ConfirmDialog } from '../../components/admin/Dialog'
import { formatWhen } from '../../components/admin/format'
import { Spinner } from '../../components/admin/PageSpinner'
import { Segmented } from '../../components/admin/Segmented'
import { Button, Card, ErrorNotice, PageHeader, controlClass } from '../../components/admin/ui'
import { EvalCategoryBars } from '../../components/evals/EvalCategoryBars'
import { BAR_METRICS, type BarMetric } from '../../components/evals/format'
import { EvalResultsTable } from '../../components/evals/EvalResultsTable'
import { EvalSummaryCards } from '../../components/evals/EvalSummaryCards'
import { isEvalRunning, useDeleteEvalRun, useEvalRun, useEvalRuns, useMe } from '../../hooks/useAdmin'

const RUN_COMMAND = 'cd backend\nuv run python -m evals.run_eval                 # English rewrite on\nuv run python -m evals.run_eval --no-rewrite    # to compare'

type GroupBy = 'category' | 'language'

/** `/admin/evals`: how accurate and safe the assistant is, from the eval runs. */
export function EvalDashboardPage() {
  const runs = useEvalRuns()
  const me = useMe()
  const [picked, setPicked] = useState<string | null>(null)
  const [comparePicked, setComparePicked] = useState<string | null | undefined>(undefined)
  const [metric, setMetric] = useState<BarMetric>('behavior_accuracy')
  const [groupBy, setGroupBy] = useState<GroupBy>('category')
  const [view, setView] = useState<'chart' | 'table'>('chart')
  const [deleting, setDeleting] = useState<EvalRun | null>(null)
  const remove = useDeleteEvalRun()

  const list = runs.data ?? []
  const runId = picked && list.some((r) => r.id === picked) ? picked : (list[0]?.id ?? null)
  // By default, compare with the run before the selected one
  const defaultCompare = list[list.findIndex((r) => r.id === runId) + 1]?.id ?? null
  const compareId =
    comparePicked === undefined ? defaultCompare : comparePicked && comparePicked !== runId ? comparePicked : null

  const run = useEvalRun(runId)
  const compare = useEvalRun(compareId)
  const isOwner = me.data?.role === 'owner'

  const header = (
    <PageHeader
      title="Quality"
      description="How the assistant scores on a fixed set of patient questions."
    />
  )

  if (runs.isPending) {
    return (
      <>
        {header}
        <div className="flex items-center gap-3 py-10 text-sm text-gray-500">
          <Spinner /> Loading runs…
        </div>
      </>
    )
  }
  if (runs.error) {
    return (
      <>
        {header}
        <ErrorNotice onRetry={() => runs.refetch()}>Couldn't load eval runs: {runs.error.message}</ErrorNotice>
      </>
    )
  }
  if (list.length === 0) {
    return (
      <>
        {header}
        <Card className="p-6">
          <h2 className="text-base font-semibold text-gray-900">No eval runs yet</h2>
          <p className="mt-1 text-sm text-gray-600">
            Start one from the command line. It takes about 15 minutes on the free model.
          </p>
          <pre className="mt-4 overflow-x-auto rounded-xl bg-gray-900 px-4 py-3 text-xs leading-relaxed text-gray-100">
            {RUN_COMMAND}
          </pre>
        </Card>
      </>
    )
  }

  const selected = run.data
  const other = compareId ? compare.data : undefined
  const groups =
    groupBy === 'category'
      ? EVAL_CATEGORIES.filter((c) => selected?.by_category[c.value] || other?.by_category[c.value]).map((c) => ({
          key: c.value,
          label: c.label,
        }))
      : LANGUAGES.filter((l) => selected?.by_language[l.value] || other?.by_language[l.value]).map((l) => ({
          key: l.value,
          label: l.label,
        }))

  return (
    <>
      {header}
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
          <RunSelect label="Run" value={runId ?? ''} runs={list} onChange={(id) => setPicked(id)} />
          <RunSelect
            label="Compare with"
            value={compareId ?? ''}
            runs={list.filter((r) => r.id !== runId)}
            onChange={(id) => setComparePicked(id || null)}
            allowNone
          />
          {isOwner && selected && (
            <Button variant="ghost" size="sm" className="ml-auto" onClick={() => setDeleting(selected)}>
              Delete run
            </Button>
          )}
          {selected && <RunMeta run={selected} />}
        </div>

        {run.error ? (
          <ErrorNotice onRetry={() => run.refetch()}>Couldn't load this run: {run.error.message}</ErrorNotice>
        ) : !selected ? (
          <div className="flex items-center gap-3 py-10 text-sm text-gray-500">
            <Spinner /> Loading run…
          </div>
        ) : (
          <>
            <EvalSummaryCards
              summary={selected.summary}
              compare={other ? { label: other.label, summary: other.summary } : undefined}
            />

            <Card>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-gray-100 px-5 py-3">
                <h2 className="mr-auto text-base font-bold text-gray-900">
                  By {groupBy}
                </h2>
                <Segmented
                  label="Group by"
                  value={groupBy}
                  onChange={setGroupBy}
                  options={[
                    { value: 'category', label: 'Category' },
                    { value: 'language', label: 'Language' },
                  ]}
                />
                {/* Five choices don't fit a phone as tabs */}
                <select
                  aria-label="Metric"
                  value={metric}
                  onChange={(e) => setMetric(e.target.value as BarMetric)}
                  className={controlClass}
                >
                  {BAR_METRICS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
                <Segmented
                  label="View"
                  value={view}
                  onChange={setView}
                  options={[
                    { value: 'chart', label: 'Chart' },
                    { value: 'table', label: 'Table' },
                  ]}
                />
              </div>
              <div className="px-5 py-4">
                <EvalCategoryBars
                  groups={groups}
                  metric={metric}
                  view={view}
                  run={{ label: selected.label, groups: groupBy === 'category' ? selected.by_category : selected.by_language }}
                  compare={
                    other
                      ? { label: other.label, groups: groupBy === 'category' ? other.by_category : other.by_language }
                      : undefined
                  }
                />
              </div>
            </Card>

            <Card>
              <h2 className="border-b border-gray-100 px-5 py-3 text-base font-bold text-gray-900">Questions</h2>
              <EvalResultsTable
                results={selected.results}
                runLabel={selected.label}
                compare={other ? { label: other.label, results: other.results } : undefined}
              />
            </Card>
          </>
        )}
      </div>

      <ConfirmDialog
        open={deleting !== null}
        title="Delete this eval run?"
        confirmLabel="Delete run"
        busy={remove.isPending}
        onClose={() => setDeleting(null)}
        onConfirm={() =>
          deleting &&
          remove.mutate(deleting.id, {
            onSuccess: () => {
              setDeleting(null)
              setPicked(null)
              setComparePicked(undefined)
            },
          })
        }
      >
        “{deleting?.label}” and its results will be deleted. The questions stay, and the patient chat is not affected.
        {remove.error && <p className="mt-2 text-red-700">{remove.error.message}</p>}
      </ConfirmDialog>
    </>
  )
}

function RunSelect({
  label,
  value,
  runs,
  onChange,
  allowNone = false,
}: {
  label: string
  value: string
  runs: EvalRun[]
  onChange: (id: string) => void
  allowNone?: boolean
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-xs font-medium text-gray-600">
      {label}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`${controlClass} max-w-xs`}
      >
        {allowNone && <option value="">Nothing</option>}
        {runs.map((r) => (
          <option key={r.id} value={r.id}>
            {r.label}, {formatWhen(r.started_at)}
          </option>
        ))}
      </select>
    </label>
  )
}

function RunMeta({ run }: { run: EvalRun }) {
  const config = run.config as { model?: string; judge_model?: string; english_rewrite?: boolean; top_k?: number }
  const minutes = run.finished_at
    ? Math.max(1, Math.round((new Date(run.finished_at).getTime() - new Date(run.started_at).getTime()) / 60_000))
    : null
  return (
    <p className="w-full text-xs text-gray-500">
      {run.finished_at ? (
        <>
          {run.question_count} questions in {minutes} min
        </>
      ) : (
        <span className="font-medium text-amber-700">
          {isEvalRunning(run) ? 'Running' : 'Stopped before it finished'}: {run.summary.total} questions so far
        </span>
      )}
      {', '}English rewrite {config.english_rewrite === false ? 'off' : 'on'}
      {config.top_k != null && <>, top {config.top_k} chunks</>}
      {config.model && <>, model {config.model}</>}
      {config.judge_model && <>, judge {config.judge_model}</>}
    </p>
  )
}
