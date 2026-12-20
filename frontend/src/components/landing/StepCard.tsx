import { m, useReducedMotion } from 'framer-motion'
import { DottedConnector } from './DottedConnector'
import { fadeUp, floatStyle, popSpring } from './motion'

export interface StepImage {
  src: string
  alt: string
  width: number
  height: number
}

interface Props {
  number: number
  title: string
  text: string
  /** Cards mode only: the step's own scene. Without it the step is plain text under the shared image. */
  image?: StepImage
  /** Not the last step: draws the dotted drop to the next badge on mobile. */
  hasNext: boolean
}

const badgePop = {
  hidden: { opacity: 0, scale: 0.6 },
  show: { opacity: 1, scale: 1, transition: popSpring },
}

/**
 * One step. Mobile: number badge on the left with a dotted line down to the next one.
 * md and up: badge centred on top, text centred below it (under its scene in single mode).
 */
export function StepCard({ number, title, text, image, hasNext }: Props) {
  const reduce = useReducedMotion()
  const card = Boolean(image)

  return (
    <m.li variants={fadeUp} className="relative flex gap-4 md:flex-col md:items-center md:gap-0">
      <m.span
        variants={badgePop}
        className="relative z-10 grid size-11 shrink-0 place-items-center rounded-full bg-clay-mint text-lg font-extrabold text-clay-deep shadow-clay"
        aria-hidden="true"
      >
        {number}
      </m.span>

      {hasNext && (
        <DottedConnector
          orientation="vertical"
          delay={0.35 + number * 0.2}
          className="absolute top-[54px] -bottom-6 left-[22px] md:hidden"
        />
      )}

      {card ? (
        <m.div
          whileHover={reduce ? undefined : { y: -6 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          className="flex-1 rounded-[30px] bg-clay-cream p-5 shadow-clay transition-shadow duration-200 hover:shadow-clay-xl md:-mt-[22px] md:w-full md:pt-10 md:text-center"
        >
          <img
            src={image!.src}
            alt={image!.alt}
            width={image!.width}
            height={image!.height}
            loading="lazy"
            decoding="async"
            className="clay-float mx-auto h-auto w-full max-w-[260px]"
            style={floatStyle(6, number * 0.8, -8)}
          />
          <StepText number={number} title={title} text={text} />
        </m.div>
      ) : (
        <div className="flex-1 pb-2 md:mt-5 md:max-w-xs md:text-center">
          <StepText number={number} title={title} text={text} />
        </div>
      )}
    </m.li>
  )
}

function StepText({ number, title, text }: { number: number; title: string; text: string }) {
  return (
    <>
      <h3 className="pt-2 text-xl font-extrabold tracking-[-0.01em] text-clay-ink md:pt-0">
        <span className="sr-only">Step {number}: </span>
        {title}
      </h3>
      <p className="mt-2 leading-relaxed text-pretty text-clay-muted">{text}</p>
    </>
  )
}
