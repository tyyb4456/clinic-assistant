import { useCallback, useRef, useState } from 'react'
import { Scene3D } from '../three/Scene3D'
import { SectionHeading } from './SectionHeading'
import { SECTION } from './site'

const COPY = {
  title: 'You send the documents. We\u00a0do\u00a0the\u00a0setup.',
  scene:
    'The assistant at work: clinic documents drop into a tray, it picks one up and reads it, then gives an answer with that document attached',
}

const STEPS = [
  {
    title: 'Upload your documents',
    text: 'Add your fees, doctor timings, test preparation and policies as PDF, Word or text files.',
  },
  {
    title: 'We set up your assistant',
    text: 'It learns only from your files, so it never makes up prices or timings.',
  },
  {
    title: 'Patients get instant answers',
    text: 'Every answer shows its source. For medical questions they are told to contact your staff, and your team gets an email.',
  },
]

/** Where the scene stands when each step is in the middle of the reading area (see `journey` in scenes.ts). */
const STEP_PROGRESS = [0.34, 0.58, 1]

/** The scene's last pose: shown while it loads, and where there is no WebGL. */
const POSTER = { src: '/how-it-works-3d.webp', width: 960, height: 860 }

/** The steps scroll past while the scene beside them (above them on phones) acts out the one being read. */
export function HowItWorks() {
  const list = useRef<HTMLOListElement>(null)
  const [active, setActive] = useState(0)

  const progress = useCallback((report: (value: number) => void) => {
    const steps = Array.from(list.current?.children ?? [])
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0

    function measure() {
      frame = 0
      // Phones: the scene covers the top half, so the reading line is lower
      const line = window.innerHeight * (window.innerWidth >= 1024 ? 0.52 : 0.72)
      const centers = steps.map((step) => {
        const box = step.getBoundingClientRect()
        return box.top + box.height / 2
      })
      const nearest = centers.reduce((best, y, i) => (Math.abs(y - line) < Math.abs(centers[best] - line) ? i : best), 0)
      setActive(nearest)
      // Reduced motion: one settled picture per step, nothing in between
      if (reduce.matches) return report(STEP_PROGRESS[nearest])

      const gap = centers[1] - centers[0]
      const points = [centers[0] - gap, ...centers]
      const values = [0, ...STEP_PROGRESS]
      const next = points.findIndex((y) => y > line)
      if (next === 0) return report(0)
      if (next === -1) return report(1)
      const share = (line - points[next - 1]) / (points[next] - points[next - 1])
      report(values[next - 1] + (values[next] - values[next - 1]) * share)
    }

    const queue = () => {
      frame ||= requestAnimationFrame(measure)
    }
    measure()
    window.addEventListener('scroll', queue, { passive: true })
    window.addEventListener('resize', queue)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', queue)
      window.removeEventListener('resize', queue)
    }
  }, [])

  return (
    <section id={SECTION.howItWorks} aria-labelledby="how-title" className="scroll-mt-20 bg-clay-canvas pt-10 pb-16 sm:pt-14 lg:pb-24">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <SectionHeading id="how-title" title={COPY.title} />

        <div className="mt-6 lg:mt-0 lg:grid lg:grid-cols-[5fr_6fr] lg:gap-16">
          {/* Opaque on phones, where the steps slide away underneath it */}
          <div className="sticky top-20 z-10 -mx-5 bg-clay-canvas px-5 sm:-mx-8 sm:px-8 lg:order-last lg:mx-0 lg:flex lg:h-[calc(100dvh-7rem)] lg:items-center lg:self-start lg:bg-transparent lg:px-0">
            <Scene3D
              scene="journey"
              label={COPY.scene}
              progress={progress}
              className="mx-auto h-[42dvh] max-w-xl lg:h-[min(100%,38rem)] lg:w-full lg:max-w-none"
              fallback={<img {...POSTER} alt="" loading="lazy" decoding="async" className="absolute inset-0 size-full object-contain dark:brightness-[0.85]" />}
            />
          </div>

          <ol ref={list} className="lg:-mt-8">
            {STEPS.map((step, index) => (
              <li
                key={step.title}
                aria-current={index === active ? 'step' : undefined}
                className="group flex min-h-[40dvh] items-center gap-5 py-6 lg:min-h-[64dvh] lg:gap-7"
              >
                <span
                  aria-hidden="true"
                  className="grid size-12 shrink-0 place-items-center self-center rounded-full bg-clay-cream-deep text-lg font-extrabold text-clay-ink transition-colors duration-300 group-aria-[current=step]:bg-clay-mint-strong group-aria-[current=step]:text-[#123f33] lg:size-16 lg:text-2xl"
                >
                  {index + 1}
                </span>
                <div className="max-w-md">
                  <h3 className="text-2xl leading-tight font-extrabold tracking-[-0.02em] text-clay-ink lg:text-[2rem]">
                    <span className="sr-only">Step {index + 1}: </span>
                    {step.title}
                  </h3>
                  <p className="mt-3 text-[17px] leading-relaxed text-pretty text-clay-muted lg:text-lg">{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  )
}
