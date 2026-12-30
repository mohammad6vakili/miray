import type { ReactNode } from 'react'
import { Brand } from './Brand'
import { Strands } from './Strands'
import s from './PanelLoading.module.css'

export function PanelLoading({
  title = 'در حال آماده‌سازی پنل شما…',
  detail,
  waiting = true,
  overlay = false,
  children,
}: {
  title?: string
  detail?: string
  waiting?: boolean
  overlay?: boolean
  children?: ReactNode
}) {
  return (
    <main className={overlay ? `${s.screen} ${s.overlay}` : s.screen}>
      <Strands className={s.strands} />
      <Strands className={s.strands} />
      <div className={s.content}>
        <Brand />
        <div className={s.track} data-waiting={waiting} aria-hidden="true" />
        <div className={s.status} role="status">
          <p>{title}</p>
          {detail && <p className={s.detail}>{detail}</p>}
        </div>
        {children && <div className={s.actions}>{children}</div>}
      </div>
    </main>
  )
}
