import { Link } from 'react-router'
import { Scene3D } from './three/Scene3D'

/** A page or clinic that isn't there: what happened, the way out, and the assistant still looking for it. */
export function LostLayout({ title, body }: { title: string; body: string }) {
  return (
    <main className="clay-scope grid min-h-dvh items-center bg-clay-canvas p-6">
      <div className="mx-auto grid w-full max-w-5xl items-center gap-8 md:grid-cols-2 md:gap-12">
        <Scene3D
          scene="lost"
          label=""
          className="mx-auto h-[min(42dvh,20rem)] w-full max-w-md md:order-last md:h-[min(70dvh,32rem)]"
          fallback={<img src="/avatar.webp" alt="" width={192} height={192} className="absolute inset-0 m-auto size-32 rounded-full bg-clay-mint" />}
        />
        <div>
          <h1 className="text-[clamp(2.25rem,5vw,3.75rem)] leading-[1.05] font-extrabold tracking-[-0.03em] text-balance text-clay-ink">{title}</h1>
          <p className="mt-4 max-w-md text-[17px] leading-relaxed text-pretty text-clay-muted">{body}</p>
          <Link
            to="/"
            className="mt-7 inline-flex min-h-12 items-center rounded-full bg-clay-ink px-6 text-[15px] font-bold text-clay-canvas transition-[opacity,transform] duration-150 hover:opacity-90 active:scale-[0.97]"
          >
            Go to the home page
          </Link>
        </div>
      </div>
    </main>
  )
}
