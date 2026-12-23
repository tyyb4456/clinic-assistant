/** The still picture of a 3D scene (transparent): shown while the scene loads, and kept where there is no WebGL. */
export function Poster({ src, width, height }: { src: string; width: number; height: number }) {
  return (
    <img
      src={src}
      width={width}
      height={height}
      alt=""
      loading="lazy"
      decoding="async"
      draggable={false}
      className="absolute inset-0 size-full object-contain select-none dark:brightness-[0.85]"
    />
  )
}
