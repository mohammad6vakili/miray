import { Skeleton } from './Skeleton'
import s from './PanelSkeleton.module.css'

export function MenuSkeleton({ className }: { className: string }) {
  return (
    <div className={className + ' ' + s.menu}>
      {[70, 102, 79, 95, 113, 76, 88, 100].map((width) => (
        <div key={width}>
          <Skeleton width={19} height={19} />
          <Skeleton width={width} height={12} />
        </div>
      ))}
    </div>
  )
}

export function RowsSkeleton() {
  return (
    <div className={s.rows}>
      {[42, 52, 38, 48].map((width) => (
        <div key={width}>
          <Skeleton width={36} height={36} radius={11} />
          <Skeleton width={width + '%'} />
          <Skeleton width="18%" height={12} />
        </div>
      ))}
    </div>
  )
}
