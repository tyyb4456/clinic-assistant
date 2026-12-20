import type { ReactNode } from 'react'
import { ClayIcon } from './icons'
import type { Tint } from './site'

export function TrustItem({ icon, tint, children }: { icon: ReactNode; tint: Tint; children: ReactNode }) {
  return (
    <li className="flex items-center gap-2.5 text-sm font-bold text-clay-ink">
      <ClayIcon tint={tint} className="size-8">
        {icon}
      </ClayIcon>
      {children}
    </li>
  )
}
