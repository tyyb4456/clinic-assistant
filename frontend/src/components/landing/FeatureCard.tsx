import type { ReactNode } from 'react'

export interface Feature {
  icon: string
  title: string
  text: string
}

function FeatureIcon({ src, className }: { src: string; className: string }) {
  return (
    <img
      src={src}
      alt=""
      width={256}
      height={256}
      loading="lazy"
      decoding="async"
      draggable={false}
      className={`shrink-0 select-none ${className}`}
    />
  )
}

/** One of the three main features: a flat tinted panel, with an example of the feature itself in `children`. */
export function FeaturePanel({ feature, tint, large = false, children }: { feature: Feature; tint: string; large?: boolean; children?: ReactNode }) {
  return (
    <li className={`flex rounded-3xl p-6 sm:p-8 ${tint} ${large ? 'flex-col lg:row-span-2' : 'flex-col-reverse justify-end gap-5 sm:flex-row sm:items-center sm:justify-between sm:gap-8'}`}>
      {large && <FeatureIcon src={feature.icon} className="size-28 sm:size-40" />}
      <div className={large ? 'mt-6 lg:mt-auto lg:pt-8' : 'min-w-0 flex-1'}>
        <h3 className={`font-extrabold tracking-[-0.015em] text-clay-ink ${large ? 'text-2xl sm:text-[28px]' : 'text-xl sm:text-2xl'}`}>
          {feature.title}
        </h3>
        <p className={`mt-2 max-w-md leading-relaxed text-pretty text-clay-ink/85 ${large ? 'text-[17px]' : ''}`}>{feature.text}</p>
        {children}
      </div>
      {!large && <FeatureIcon src={feature.icon} className="size-24 sm:size-32" />}
    </li>
  )
}

/** A supporting feature: icon and text on the page itself, no card. */
export function FeatureItem({ feature }: { feature: Feature }) {
  return (
    <li className="flex items-start gap-4">
      <FeatureIcon src={feature.icon} className="size-16" />
      <div>
        <h3 className="text-lg font-extrabold tracking-[-0.01em] text-clay-ink">{feature.title}</h3>
        <p className="mt-1 leading-relaxed text-pretty text-clay-muted">{feature.text}</p>
      </div>
    </li>
  )
}
