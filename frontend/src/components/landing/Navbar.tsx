import { m, useReducedMotion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { ThemeToggle } from '../../theme/ThemeToggle'
import { ClayButton } from './ClayButton'
import { CloseIcon, MenuIcon } from './icons'
import { MobileMenu, type NavLink } from './MobileMenu'
import { EASE_OUT } from './motion'
import { SECTION, SITE } from './site'
import { useScrollDirection, useScrollSpy } from './useScrollSpy'

const COPY = {
  brand: SITE.brand, // edit in site.ts
  links: [
    { label: 'How it works', href: `#${SECTION.howItWorks}`, id: SECTION.howItWorks },
    { label: 'Features', href: `#${SECTION.features}`, id: SECTION.features },
    { label: 'Safety', href: `#${SECTION.safety}`, id: SECTION.safety },
    { label: 'Pilot', href: `#${SECTION.pilot}`, id: SECTION.pilot },
  ] satisfies NavLink[],
  demo: { label: 'Live demo', to: SITE.demoUrl },
  pilot: { label: 'Book a free pilot', href: `#${SECTION.pilot}` },
  openMenu: 'Open menu',
  closeMenu: 'Close menu',
  navLabel: 'Primary',
}

const MENU_ID = 'mobile-menu'
const SECTION_IDS = COPY.links.map((link) => link.id)

/**
 * Floating clay bar. Slides away while scrolling down and back on scroll up; stays put while the
 * mobile menu is open or anything in it has keyboard focus. Desktop layout from lg: below that the
 * four links and two buttons do not fit on one line, so the hamburger takes over.
 */
export function Navbar() {
  const reduce = useReducedMotion()
  const active = useScrollSpy(SECTION_IDS)
  const { scrolled, hidden } = useScrollDirection(24)
  const [menuOpen, setMenuOpen] = useState(false)
  const [focusInside, setFocusInside] = useState(false)
  const headerRef = useRef<HTMLElement>(null)
  const toggleRef = useRef<HTMLButtonElement>(null)

  // Close the menu on Escape (focus back on the toggle) and on a tap outside the bar and panel
  useEffect(() => {
    if (!menuOpen) return
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMenuOpen(false)
        toggleRef.current?.focus()
      }
    }
    function onPointer(event: PointerEvent) {
      if (!headerRef.current?.contains(event.target as Node)) setMenuOpen(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointer)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointer)
    }
  }, [menuOpen])

  // The menu panel only exists below lg: close it if the window grows past that
  useEffect(() => {
    const wide = window.matchMedia('(min-width: 64rem)')
    const onChange = () => wide.matches && setMenuOpen(false)
    wide.addEventListener('change', onChange)
    return () => wide.removeEventListener('change', onChange)
  }, [])

  const tucked = hidden && !menuOpen && !focusInside

  return (
    <m.header
      ref={headerRef}
      initial={reduce ? false : { y: -24, opacity: 0 }}
      animate={{ y: tucked ? (reduce ? 0 : '-140%') : 0, opacity: tucked && reduce ? 0 : 1 }}
      transition={reduce ? { duration: 0 } : { duration: 0.3, ease: EASE_OUT }}
      onFocus={() => setFocusInside(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocusInside(false)
      }}
      className="fixed inset-x-0 top-3 z-50 px-3 sm:px-5"
    >
      <div className="relative mx-auto max-w-6xl">
        <div
          className={`flex h-16 items-center justify-between gap-3 rounded-full pr-2.5 pl-3 transition-[background-color,box-shadow] duration-300 ${
            // Liquid glass on the clay pill: a frosted face and a lit top edge (index.css)
            scrolled || menuOpen ? 'glass-pane glass-rim' : 'glass-pane glass-rim-soft'
          }`}
        >
          <a href="#landing" className="flex min-h-11 items-center gap-2.5 rounded-full pr-2 font-extrabold text-clay-ink">
            <img
              src={SITE.avatar.src}
              alt=""
              width={SITE.avatar.width}
              height={SITE.avatar.height}
              className="size-9 rounded-full shadow-clay"
            />
            <span className="text-[17px] tracking-[-0.01em]">{COPY.brand}</span>
          </a>

          <nav aria-label={COPY.navLabel} className="hidden lg:block">
            <ul className="flex items-center gap-1">
              {COPY.links.map((link) => {
                const current = active === link.id
                return (
                  <li key={link.id} className="relative">
                    {current && (
                      <m.span
                        layoutId="nav-active-pill"
                        className="absolute inset-0 rounded-full bg-clay-mint shadow-clay"
                        transition={{ type: 'spring', duration: 0.4, bounce: 0.15 }}
                        aria-hidden="true"
                      />
                    )}
                    <a
                      href={link.href}
                      aria-current={current ? 'location' : undefined}
                      className={`relative flex min-h-10 items-center rounded-full px-4 text-[15px] font-bold transition-colors duration-150 ${
                        current ? 'text-clay-deep' : 'text-clay-ink hover:text-clay-deep'
                      }`}
                    >
                      {link.label}
                    </a>
                  </li>
                )
              })}
            </ul>
          </nav>

          <div className="hidden items-center gap-2 lg:flex">
            <ThemeToggle />
            <ClayButton to={COPY.demo.to} variant="secondary" size="sm">
              {COPY.demo.label}
            </ClayButton>
            <ClayButton href={COPY.pilot.href} size="sm">
              {COPY.pilot.label}
            </ClayButton>
          </div>

          <div className="flex items-center gap-2 lg:hidden">
          <ThemeToggle />
          <button
            ref={toggleRef}
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-expanded={menuOpen}
            aria-controls={MENU_ID}
            aria-label={menuOpen ? COPY.closeMenu : COPY.openMenu}
            className="grid size-11 place-items-center rounded-full bg-clay-cream text-clay-ink shadow-clay transition-shadow duration-200 active:shadow-none"
          >
            {menuOpen ? <CloseIcon /> : <MenuIcon />}
          </button>
          </div>
        </div>

        <MobileMenu
          id={MENU_ID}
          open={menuOpen}
          links={COPY.links}
          active={active}
          demo={COPY.demo}
          pilot={COPY.pilot}
          onClose={() => setMenuOpen(false)}
        />
      </div>
    </m.header>
  )
}
