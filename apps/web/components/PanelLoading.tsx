import { Brand } from './Brand'
import { Strands } from './Strands'
import s from './PanelLoading.module.css'

export function PanelLoading({ title = 'در حال آماده‌سازی پنل شما…' }: { title?: string }) {
  return (
    <main className={s.screen}>
      <Strands className={s.strands} />
      <Strands className={s.strands} />
      <div className={s.content}>
        <Brand />
        <div className={s.track} aria-hidden="true" />
        <p role="status">{title}</p>
      </div>
    </main>
  )
}
