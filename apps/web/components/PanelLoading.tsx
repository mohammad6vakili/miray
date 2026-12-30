import type { ReactNode } from 'react'
import { CircleAlert } from 'lucide-react'
import { Brand } from './Brand'
import { Strands } from './Strands'
import s from './PanelLoading.module.css'

export function PanelLoading({
  title = 'در حال آماده‌سازی پنل شما…',
  detail,
  waiting = true,
  overlay = false,
  launch = false,
  children,
}: {
  title?: string
  detail?: string
  waiting?: boolean
  overlay?: boolean
  launch?: boolean
  children?: ReactNode
}) {
  const Container = overlay ? 'div' : 'main'
  return (
    <Container className={overlay ? `${s.screen} ${s.overlay}` : s.screen}>
      <Strands className={s.strands} />
      <Strands className={s.strands} />
      <div className={s.content} data-launch={launch || undefined}>
        <Brand />
        <div className={s.panel}>
          {launch && !waiting ? (
            <span className={s.noticeIcon} aria-hidden="true">
              <CircleAlert size={23} strokeWidth={1.7} />
            </span>
          ) : (
            <div className={s.track} data-waiting={waiting} aria-hidden="true" />
          )}
          <div className={s.status} role="status">
            {launch ? <h1>{title}</h1> : <p>{title}</p>}
            {detail && <p className={s.detail}>{detail}</p>}
          </div>
          {children && <div className={s.actions}>{children}</div>}
        </div>
      </div>
    </Container>
  )
}
