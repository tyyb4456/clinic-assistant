import { GlassTabs } from '@/components/liquid-glass/glass-tabs'

/** One choice among a few that changes what the page shows: a glass lens travels to the pick. */
export function Segmented<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string
  value: T
  onChange: (value: T) => void
  options: readonly { value: T; label: string }[]
}) {
  return (
    <GlassTabs
      aria-label={label}
      size="lg"
      value={value}
      onValueChange={onChange}
      options={options}
      highlightClassName="bg-clay-surface"
      className="self-start"
    />
  )
}
