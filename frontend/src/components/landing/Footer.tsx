import { Link } from 'react-router'
import { SITE } from './site'

const COPY = {
  demo: 'Live demo',
  staff: 'Clinic staff sign in',
  smallPrint: (year: number) => `© ${year} ${SITE.owner}`,
}

const YEAR = new Date().getFullYear()

const LINK = 'inline-flex min-h-11 items-center underline-offset-4 transition-colors duration-150 hover:text-clay-ink hover:underline'

/** One quiet row: who made it, and the links that are nowhere else on the page. */
export function Footer() {
  return (
    <footer className="bg-clay-canvas">
      <div className="mx-auto flex max-w-7xl flex-col gap-x-8 gap-y-2 px-5 py-8 text-sm text-clay-muted sm:px-8 md:flex-row md:items-center md:justify-between">
        <p>{COPY.smallPrint(YEAR)}</p>
        <ul className="flex flex-wrap gap-x-6">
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
          <li>
            <a href={`mailto:${SITE.contact.email}`} className={LINK}>
              {SITE.contact.email}
            </a>
          </li>
        </ul>
      </div>
    </footer>
  )
}
