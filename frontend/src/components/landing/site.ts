/** Landing page settings shared by several sections. Edit here, not in the components. */
export const SITE = {
  brand: 'ClinicDesk AI', // placeholder product name
  owner: 'Tayyab Hussain', // shown in the footer
  avatar: { src: '/avatar.webp', width: 192, height: 192 },
  /** "Try the live demo" goes to /chat, which redirects to this clinic's chat (see App.tsx). */
  demoUrl: '/chat',
  /** An .mp4 in /public, for example '/demo.mp4'. Empty: the hero has no "Watch" button. */
  demoVideo: '' as string,
  contact: {
    email: 'igntayyab@gmail.com',
  },
} as const

/** Section ids: the navbar, footer and buttons scroll to these. */
export const SECTION = {
  howItWorks: 'how-it-works',
  features: 'features',
  pilot: 'pilot',
  pilotForm: 'pilot-form',
} as const

