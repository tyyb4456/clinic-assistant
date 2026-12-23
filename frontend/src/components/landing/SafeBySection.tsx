import { Scene3D } from '../three/Scene3D'
import { ClayIcon, DocumentIcon, LockIcon, NoPillIcon, SirenIcon } from './icons'
import { Poster } from './Poster'
import { ProofChatCard } from './ProofChatCard'
import { SectionHeading } from './SectionHeading'
import { SECTION } from './site'

const COPY = {
  title: "It knows what it shouldn't answer.",
  points: [
    'No diagnosis or medicine advice. Patients are told to ask your staff, and your team gets an email.',
    'Emergencies point patients to urgent care immediately.',
    "Answers come only from your documents. If they don't cover it, it says so.",
    'No name or login needed. Chats are anonymous; messages are saved so the chat and your question log work.',
  ],
}

const POINT_ICONS = [
  { icon: <NoPillIcon />, tint: 'peach' },
  { icon: <SirenIcon />, tint: 'peach' },
  { icon: <DocumentIcon />, tint: 'sky' },
  { icon: <LockIcon />, tint: 'mint' },
] as const

const SCENE = 'A question about medicine reaches the assistant, which holds up a shield and passes it to a staff member at the front desk, along with an email'

export function SafeBySection() {
  return (
    <section
      id={SECTION.safety}
      aria-labelledby="safety-title"
      className="scroll-mt-24 bg-clay-safe-to py-20 sm:py-24"
    >
      <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 sm:px-8 lg:grid-cols-[42fr_58fr] lg:gap-12">
        <div>
          <SectionHeading id="safety-title" title={COPY.title} />
          <ul className="mt-8 flex flex-col gap-5">
            {COPY.points.map((point, index) => (
              <li key={point} className="flex items-start gap-4">
                <ClayIcon tint={POINT_ICONS[index].tint} className="size-11">
                  {POINT_ICONS[index].icon}
                </ClayIcon>
                <p className="pt-2.5 leading-relaxed text-pretty text-clay-ink">{point}</p>
              </li>
            ))}
          </ul>
        </div>

        {/* The handoff acted out, then the same thing as the patient sees it */}
        <div>
          <Scene3D
            scene="handoff"
            label={SCENE}
            className="aspect-[1280/725] w-full cursor-pointer"
            fallback={<Poster src="/safe-3d.webp" width={1280} height={725} />}
          />
          <ProofChatCard className="mx-auto mt-6 w-full max-w-sm lg:mt-2 lg:ml-6" />
        </div>
      </div>
    </section>
  )
}
