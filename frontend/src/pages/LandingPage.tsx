import { domMax, LazyMotion, MotionConfig } from 'framer-motion'
import { useEffect } from 'react'
import { FinalCTA } from '../components/landing/FinalCTA'
import { Features } from '../components/landing/Features'
import { Footer } from '../components/landing/Footer'
import { Hero } from '../components/landing/Hero'
import { HowItWorks } from '../components/landing/HowItWorks'
import { Navbar } from '../components/landing/Navbar'
import { Pilot } from '../components/landing/Pilot'
import { SafeBySection } from '../components/landing/SafeBySection'

const TITLE = 'ClinicDesk AI: your clinic front desk, answering 24/7'

/**
 * `/`: the marketing page for clinics. Loaded as its own chunk (see App.tsx) so framer-motion never
 * ships with the patient chat. Patients still reach their clinic through /c/{slug}.
 *
 * MotionConfig reducedMotion="user": with reduced motion on, Framer drops transform and layout
 * animation everywhere on the page (fades stay). The 3D scenes check it themselves and hold still (three/stage.ts).
 */
export default function LandingPage() {
  useEffect(() => {
    const previous = document.title
    document.title = TITLE
    return () => {
      document.title = previous
    }
  }, [])

  return (
    <LazyMotion features={domMax} strict>
      <MotionConfig reducedMotion="user">
        <div id="landing" className="bg-clay-canvas text-clay-ink">
          <Navbar />
          <main>
            <Hero />
            <HowItWorks />
            <Features />
            <SafeBySection />
            <Pilot />
            <FinalCTA />
          </main>
          <Footer />
        </div>
      </MotionConfig>
    </LazyMotion>
  )
}
