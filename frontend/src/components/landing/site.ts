/** Landing page settings shared by several sections. Edit here, not in the components. */
export const SITE = {
  brand: 'ClinicDesk AI', // placeholder product name
  owner: '[Your Name]', // shown in the footer's small print
  avatar: { src: '/avatar.webp', width: 192, height: 192 },
  /** "Try the live demo" goes to /chat, which redirects to this clinic's chat (see App.tsx). */
  demoUrl: '/chat',
  /** An .mp4 in /public, for example '/demo.mp4'. Empty: the hero has no "Watch" button. */
  demoVideo: '' as string,
  contact: {
    email: 'hello@example.com',
    whatsapp: '+92 300 0000000',
  },
} as const

/** Section ids: the navbar, footer and buttons scroll to these. */
export const SECTION = {
  howItWorks: 'how-it-works',
  features: 'features',
  safety: 'safety',
  pilot: 'pilot',
  pilotForm: 'pilot-form',
} as const

/** Accent tints for clay circles. */
export type Tint = 'mint' | 'sky' | 'peach'

/** wa.me wants digits only. */
export function whatsappHref(number: string): string {
  return `https://wa.me/${number.replace(/\D/g, '')}`
}
