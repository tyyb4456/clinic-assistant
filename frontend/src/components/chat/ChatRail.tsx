import { ThemeToggle } from '../../theme/ThemeToggle'
import { PhoneIcon } from './ChatHeader'
import { type ChatText, telHref } from './chatText'

/**
 * The clay side rail (md and up). It holds only what a patient can actually do here: the chat
 * itself (current), calling the clinic, and the light/dark switch at the bottom. On phones the
 * call button and the switch sit in the header instead.
 */
export function ChatRail({ contact, text }: { contact: string | null; text: ChatText }) {
  return (
    <nav
      aria-label="Chat"
      className="hidden w-[88px] shrink-0 flex-col items-center gap-4 rounded-[32px] bg-clay-cream py-6 shadow-clay-lg md:flex"
    >
      <span
        aria-current="page"
        title="Chat"
        className="grid size-14 place-items-center rounded-[20px] bg-clay-mint text-clay-deep shadow-clay"
      >
        <svg viewBox="0 0 24 24" className="size-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M14 9a5 5 0 0 0-10 0c0 1.1.4 2.2 1 3l-.8 2.8L7 14a5 5 0 0 0 7-5Z" />
          <path d="M10 15.5a5 5 0 0 0 7.4 1.6L20.2 18l-.8-2.8A5 5 0 0 0 16.5 9" />
        </svg>
        <span className="sr-only">Chat</span>
      </span>

      {contact && (
        <a
          href={telHref(contact)}
          aria-label={text.call(contact)}
          title={text.call(contact)}
          className="grid size-14 place-items-center rounded-[20px] text-clay-muted transition-[background-color,color,box-shadow] duration-200 hover:bg-clay-surface hover:text-clay-deep hover:shadow-clay"
        >
          <PhoneIcon className="size-6" />
        </a>
      )}

      <ThemeToggle className="mt-auto" />
    </nav>
  )
}
