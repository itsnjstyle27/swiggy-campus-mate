import { cn } from '@/lib/utils'

/** One picture from public/art. `size` is the drawn size in px: small ones load the 240 px file. */
export function Art({ name, size = 96, className, alt = '', eager }: { name: string; size?: number; className?: string; alt?: string; eager?: boolean }) {
  return (
    // The files are already sized and compressed, so the image optimiser has nothing to add.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/art/${size <= 120 ? 's/' : ''}${name}.webp`}
      width={size}
      height={size}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding='async'
      draggable={false}
      className={cn('pointer-events-none shrink-0 object-contain select-none', className)}
      style={{ width: size, height: size }}
    />
  )
}

/** A dish on a soft plate-coloured tile, used wherever a dish is listed. */
export function DishTile({ name, size = 64, className }: { name: string; size?: number; className?: string }) {
  return (
    <span className={cn('dish-tile grid shrink-0 place-items-center overflow-hidden rounded-2xl', className)} style={{ width: size, height: size }}>
      <Art name={name} size={Math.round(size * 0.94)} />
    </span>
  )
}
