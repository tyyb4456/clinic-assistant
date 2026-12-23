import { lazy, Suspense } from 'react'
import { Link } from 'react-router'
import { ClayButton } from './ClayButton'
import { SITE } from './site'

// The glass (WebGL) arrives after the page. Until then the clay button stands in at the same height.
const GlassButton = lazy(() => import('@/components/liquid-glass/glass-button'))

/** The page's one glass control: the hero's main action. */
export function DemoButton({ children }: { children: string }) {
  return (
    <Suspense
      fallback={
        <ClayButton to={SITE.demoUrl} fullOnMobile>
          {children}
        </ClayButton>
      }
    >
      <GlassButton asChild material="tinted" size="lg" className="w-full bg-[#a5dcc4] font-bold text-[#123f33] sm:w-auto">
        <Link to={SITE.demoUrl}>{children}</Link>
      </GlassButton>
    </Suspense>
  )
}
