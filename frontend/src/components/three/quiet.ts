/**
 * Building a scene keeps the browser busy for a moment. This queue spends that moment when nobody
 * notices: one scene at a time, when the browser is idle and the page is not being scrolled. A
 * scene the visitor has already reached does not wait for the scrolling to stop.
 */
interface Job {
  box: HTMLElement
  build: () => Promise<void>
}

const QUIET_MS = 250
const jobs: Job[] = []
let running = false
let lastScroll = -Infinity

const onScroll = () => {
  lastScroll = performance.now()
}

export function buildWhenQuiet(box: HTMLElement, build: () => Promise<void>): () => void {
  const job = { box, build }
  jobs.push(job)
  if (!running) void run()
  return () => {
    const index = jobs.indexOf(job)
    if (index >= 0) jobs.splice(index, 1)
  }
}

async function run() {
  running = true
  window.addEventListener('scroll', onScroll, { passive: true, capture: true })
  while (jobs.length) {
    await idle()
    const reached = jobs.findIndex(({ box }) => onScreen(box))
    if (reached < 0 && performance.now() - lastScroll < QUIET_MS) {
      await new Promise((resolve) => setTimeout(resolve, QUIET_MS))
      continue
    }
    const [job] = jobs.splice(Math.max(reached, 0), 1)
    await job?.build()
  }
  window.removeEventListener('scroll', onScroll, { capture: true })
  running = false
}

function onScreen(box: HTMLElement): boolean {
  const { top, bottom } = box.getBoundingClientRect()
  return bottom > 0 && top < window.innerHeight
}

/** Safari has no requestIdleCallback: a short timeout does the same job there. */
function idle(): Promise<void> {
  return new Promise((resolve) => {
    if ('requestIdleCallback' in window) window.requestIdleCallback(() => resolve(), { timeout: 1000 })
    else setTimeout(resolve, 150)
  })
}
