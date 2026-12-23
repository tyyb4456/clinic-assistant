import { m, useReducedMotion } from 'framer-motion'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { press } from './motion'

type Variant = 'primary' | 'secondary' | 'ink' | 'glass'

const BASE =
  'inline-flex items-center justify-center gap-2 rounded-full font-bold whitespace-nowrap select-none transition-[box-shadow,filter] duration-200 ease-out'

const SIZE = {
  md: 'min-h-12 px-6 text-[15px]',
  sm: 'min-h-11 px-4.5 text-sm', // inside the navbar; still a 44px touch target
}

const VARIANT: Record<Variant, string> = {
  // Dark green text on light mint: about 7:1
  primary: 'bg-[linear-gradient(180deg,#c4ead8_0%,#93d3b8_100%)] text-[#123f33] shadow-clay-mint hover:shadow-[inset_0_2px_1px_rgb(255_255_255/0.7),inset_0_-4px_8px_rgb(18_63_51/0.12),0_4px_8px_rgb(18_63_51/0.1),0_18px_30px_-10px_rgb(31_107_85/0.55)]',
  secondary: 'bg-clay-cream text-clay-ink shadow-clay hover:shadow-clay-lg',
  // The hero's main action: mint glass with a lit rim. Plain CSS, so it costs nothing while scrolling
  glass: 'bg-[#a5dcc4] text-[#123f33] shadow-clay-glass hover:brightness-[1.04]',
  // For tinted panels where mint would blend in
  ink: 'bg-clay-ink text-clay-canvas shadow-[inset_0_2px_1px_rgb(255_255_255/0.15),0_14px_28px_-12px_rgb(23_51_47/0.6)] hover:shadow-[inset_0_2px_1px_rgb(255_255_255/0.15),0_20px_34px_-12px_rgb(23_51_47/0.7)]',
}

const MotionLink = m.create(Link)

interface CommonProps {
  variant?: Variant
  size?: keyof typeof SIZE
  children: ReactNode
  className?: string
  /** Full width below the sm breakpoint, natural width above. */
  fullOnMobile?: boolean
}

type Props = CommonProps &
  (
    | { to: string; href?: never; onClick?: () => void; type?: never } // in-app route
    | { href: string; to?: never; onClick?: () => void; type?: never } // anchor (#section) or external
    | { onClick?: () => void; type?: 'button' | 'submit'; to?: never; href?: never; disabled?: boolean }
  )

/** Clay button: dips to 0.97 on tap, lifts 2px on hover (fine pointers only, none with reduced motion). */
export function ClayButton(props: Props) {
  const { variant = 'primary', size = 'md', children, className = '', fullOnMobile = false } = props
  const reduce = useReducedMotion()
  const classes = `${BASE} ${SIZE[size]} ${VARIANT[variant]} ${fullOnMobile ? 'w-full sm:w-auto' : ''} ${className}`
  const motionProps = reduce ? {} : { whileHover: { y: -2 }, whileTap: { scale: 0.97 }, transition: press }

  if ('to' in props && props.to) {
    return (
      <MotionLink to={props.to} onClick={props.onClick} className={classes} {...motionProps}>
        {children}
      </MotionLink>
    )
  }
  if ('href' in props && props.href) {
    return (
      <m.a href={props.href} onClick={props.onClick} className={classes} {...motionProps}>
        {children}
      </m.a>
    )
  }
  const { type = 'button', disabled } = props as { type?: 'button' | 'submit'; disabled?: boolean }
  return (
    <m.button
      type={type}
      onClick={props.onClick}
      disabled={disabled}
      className={`${classes} disabled:cursor-wait disabled:opacity-70`}
      {...motionProps}
    >
      {children}
    </m.button>
  )
}
