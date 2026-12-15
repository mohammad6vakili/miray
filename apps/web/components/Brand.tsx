import s from './Brand.module.css'

export function Brand() {
  return (
    <span className={s.brand} dir="ltr" aria-label="Miray">
      <svg width="38" height="38" viewBox="0 0 48 48" aria-hidden="true">
        <use href="/miray.svg#flower" />
      </svg>
      Miray
    </span>
  )
}
