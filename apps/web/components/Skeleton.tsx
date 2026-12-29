import type { CSSProperties, ReactNode } from 'react'
import s from './Skeleton.module.css'

type Shape = {
  width?: CSSProperties['width']
  height?: CSSProperties['height']
  radius?: CSSProperties['borderRadius']
  className?: string
}

export function Skeleton({ width, height, radius, className }: Shape) {
  return (
    <span
      aria-hidden="true"
      className={className ? s.shape + ' ' + className : s.shape}
      style={{ width, height, borderRadius: radius }}
    />
  )
}

export function SkeletonGroup({
  children,
  className,
  label = 'در حال دریافت اطلاعات',
}: {
  children: ReactNode
  className?: string
  label?: string
}) {
  return (
    <div role="status" aria-label={label} className={className}>
      {children}
    </div>
  )
}
