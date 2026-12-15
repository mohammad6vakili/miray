type Props = { name: string; className?: string }

export function PhotoThumb({ name, className }: Props) {
  return (
    <img
      className={className}
      src={'/photos/thumbs/' + name + '.webp'}
      alt=""
      width={56}
      height={56}
      loading="lazy"
      decoding="async"
    />
  )
}
