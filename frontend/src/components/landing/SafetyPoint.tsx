import { m } from 'framer-motion'
import type { ReactNode } from 'react'
import { ClayIcon } from './icons'
import type { Tint } from './site'
import { fadeUp } from './motion'

export function SafetyPoint({ icon, tint, children }: { icon: ReactNode; tint: Tint; children: ReactNode }) {
  return (
    <m.li variants={fadeUp} className="flex items-start gap-4">
      <ClayIcon tint={tint} className="size-11">
        {icon}
      </ClayIcon>
      <p className="pt-2.5 leading-relaxed text-pretty text-clay-ink">{children}</p>
    </m.li>
  )
}
