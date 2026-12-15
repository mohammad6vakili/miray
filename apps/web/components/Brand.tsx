import s from './Brand.module.css'
export function Brand() {
  return (
    <span className={s.brand} dir="ltr" lang="en" aria-label="Miray">
      <svg viewBox="0 0 54 46" aria-hidden="true">
        <use href="/miray.svg#monogram" />
      </svg>
      Miray
    </span>
  )
}
