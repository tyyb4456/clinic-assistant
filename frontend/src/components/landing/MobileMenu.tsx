import { AnimatePresence, m, useReducedMotion } from 'framer-motion'
import { ClayButton } from './ClayButton'

export interface NavLink {
  label: string
  href: string
  id: string
}

interface Props {
  id: string
  open: boolean
  links: readonly NavLink[]
  active: string | null
  demo: { label: string; to: string }
  pilot: { label: string; href: string }
  onClose: () => void
}

/** Dropdown panel under the bar. Closing on outside tap and Escape is handled by Navbar. */
export function MobileMenu({ id, open, links, active, demo, pilot, onClose }: Props) {
  const reduce = useReducedMotion()
  const spring = reduce ? { duration: 0 } : ({ type: 'spring', duration: 0.35, bounce: 0.15 } as const)

  return (
    <AnimatePresence>
      {open && (
        <m.div
          id={id}
          initial={{ opacity: 0, y: reduce ? 0 : -8, scale: reduce ? 1 : 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1, transition: spring }}
          exit={{ opacity: 0, y: reduce ? 0 : -6, scale: reduce ? 1 : 0.98, transition: { duration: reduce ? 0 : 0.15 } }}
          style={{ transformOrigin: 'top center' }}
          className="absolute inset-x-0 top-full mt-2 rounded-[28px] bg-clay-cream p-3 shadow-clay-xl lg:hidden"
        >
          <m.ul
            initial="hidden"
            animate="show"
            variants={{ hidden: {}, show: { transition: { staggerChildren: reduce ? 0 : 0.05, delayChildren: reduce ? 0 : 0.05 } } }}
            className="flex flex-col"
          >
            {links.map((link) => (
              <m.li
                key={link.id}
                variants={{ hidden: { opacity: 0, y: reduce ? 0 : -4 }, show: { opacity: 1, y: 0 } }}
                transition={{ duration: reduce ? 0 : 0.2 }}
              >
                <a
                  href={link.href}
                  onClick={onClose}
                  aria-current={active === link.id ? 'location' : undefined}
                  className={`flex min-h-12 items-center rounded-2xl px-4 text-[17px] font-bold text-clay-ink ${
                    active === link.id ? 'bg-clay-mint shadow-clay' : 'hover:bg-clay-canvas'
                  }`}
                >
                  {link.label}
                </a>
              </m.li>
            ))}
          </m.ul>
          <div className="mt-3 flex flex-col gap-2.5 border-t border-clay-cream-deep px-1 pt-4 pb-1">
            <ClayButton to={demo.to} variant="secondary" onClick={onClose} className="w-full">
              {demo.label}
            </ClayButton>
            <ClayButton href={pilot.href} onClick={onClose} className="w-full">
              {pilot.label}
            </ClayButton>
          </div>
        </m.div>
      )}
    </AnimatePresence>
  )
}
