import { Link } from 'react-router'
import { ChatIcon, MailIcon } from './icons'
import { SECTION, SITE, whatsappHref } from './site'

const COPY = {
  tagline: 'AI front desk assistant for clinics.',
  navLabel: 'Footer',
  linksTitle: 'Explore',
  links: [
    { label: 'How it works', href: `#${SECTION.howItWorks}` },
    { label: 'Features', href: `#${SECTION.features}` },
    { label: 'Safety', href: `#${SECTION.safety}` },
  ],
  demo: 'Live demo',
  staff: 'Clinic staff sign in',
  contactTitle: 'Contact',
  email: SITE.contact.email, // edit in site.ts
  whatsapp: SITE.contact.whatsapp,
  smallPrint: (year: number) => `© ${year} ${SITE.owner}. Demo uses fictional clinic data.`,
}

const YEAR = new Date().getFullYear()

const LINK = 'inline-flex min-h-11 items-center rounded-lg font-bold text-clay-ink underline-offset-4 hover:text-clay-deep hover:underline'

export function Footer() {
  return (
    <footer className="border-t border-clay-cream-deep bg-clay-cream">
      <div className="mx-auto grid max-w-7xl gap-10 px-5 py-14 sm:px-8 md:grid-cols-[1.3fr_1fr_1fr]">
        <div>
          <p className="flex items-center gap-3 text-lg font-extrabold text-clay-ink">
            <img src={SITE.avatar.src} alt="" width={SITE.avatar.width} height={SITE.avatar.height} loading="lazy" className="size-9 rounded-full shadow-clay" />
            {SITE.brand}
          </p>
          <p className="mt-3 max-w-xs text-clay-muted">{COPY.tagline}</p>
        </div>

        <nav aria-label={COPY.navLabel}>
          <h2 className="text-sm font-bold text-clay-muted">{COPY.linksTitle}</h2>
          <ul className="mt-2">
            {COPY.links.map((link) => (
              <li key={link.href}>
                <a href={link.href} className={LINK}>
                  {link.label}
                </a>
              </li>
            ))}
            <li>
              <Link to={SITE.demoUrl} className={LINK}>
                {COPY.demo}
              </Link>
            </li>
            <li>
              <Link to="/admin" className={LINK}>
                {COPY.staff}
              </Link>
            </li>
          </ul>
        </nav>

        <div>
          <h2 className="text-sm font-bold text-clay-muted">{COPY.contactTitle}</h2>
          <ul className="mt-2">
            <li>
              <a href={`mailto:${COPY.email}`} className={`${LINK} gap-2.5`}>
                <MailIcon className="size-[18px] text-clay-deep" />
                {COPY.email}
              </a>
            </li>
            <li>
              <a href={whatsappHref(COPY.whatsapp)} target="_blank" rel="noreferrer" className={`${LINK} gap-2.5`}>
                <ChatIcon className="size-[18px] text-clay-deep" />
                <span>
                  <span className="sr-only">WhatsApp: </span>
                  {COPY.whatsapp}
                </span>
              </a>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-clay-cream-deep">
        <p className="mx-auto max-w-7xl px-5 py-6 text-sm text-clay-muted sm:px-8">{COPY.smallPrint(YEAR)}</p>
      </div>
    </footer>
  )
}
