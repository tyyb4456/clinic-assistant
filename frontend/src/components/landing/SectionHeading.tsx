/** A section's h2, with an optional line under it when there is something to add. */
export function SectionHeading({
  id,
  title,
  subtitle,
  align = 'left',
}: {
  id: string // for aria-labelledby on the section
  title: string
  subtitle?: string
  align?: 'center' | 'left'
}) {
  return (
    <div className={align === 'center' ? 'mx-auto max-w-3xl text-center' : 'max-w-3xl'}>
      <h2
        id={id}
        className="text-[clamp(2.25rem,5vw,3.75rem)] leading-[1.04] font-extrabold tracking-[-0.025em] text-balance text-clay-ink"
      >
        {title}
      </h2>
      {subtitle && <p className="mt-4 text-[17px] leading-relaxed text-pretty text-clay-muted sm:text-lg">{subtitle}</p>}
    </div>
  )
}
