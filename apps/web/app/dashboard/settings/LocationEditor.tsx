import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Crosshair, MapPin, Trash2 } from 'lucide-react'
import type { CircleMarker, Map as LeafletMap } from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { FieldError } from '@/components/Controls'
import { AddressInput } from '@/components/Inputs'
import { englishDigits, isBranchLocation, type Branch, type BranchLocation } from '@/lib/api'
import { Dialog } from '../shared'
import s from '../dashboard.module.css'
import c from './LocationEditor.module.css'

function coordinates(text: string) {
  const pair = englishDigits(text)
    .replaceAll('٫', '.')
    .trim()
    .split(/\s*[,،]\s*|\s+/)
  if (pair.length !== 2 || pair.some((x) => !/^[-+]?\d+(?:\.\d+)?$/.test(x))) return null
  const location = { lat: Number(pair[0]), lng: Number(pair[1]) }
  return isBranchLocation(location) ? location : null
}
const formatPoint = ({ lat, lng }: BranchLocation) => Number(lat.toFixed(6)) + ', ' + Number(lng.toFixed(6))

function BranchMap({ point, choose }: { point: BranchLocation | null; choose: (value: string) => void }) {
  const host = useRef<HTMLDivElement>(null)
  const map = useRef<LeafletMap>(null)
  const pin = useRef<CircleMarker>(null)
  const [initial] = useState(point)
  const [tiles, setTiles] = useState<'loading' | 'ready' | 'unavailable'>('loading')
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const target = host.current!
    let active = true
    const observer = new ResizeObserver(() => map.current?.invalidateSize())
    observer.observe(target)
    import('leaflet')
      .then((L) => {
        if (!active) return
        const view = L.map(target, {
          scrollWheelZoom: false,
          doubleClickZoom: false,
          zoomControl: false,
        }).setView(initial ?? [32.4, 53.6], initial ? 16 : 5)
        map.current = view
        view.attributionControl.setPrefix(false)
        L.control.zoom({ zoomInTitle: 'بزرگ‌نمایی', zoomOutTitle: 'کوچک‌نمایی' }).addTo(view)
        let loaded = false
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
          maxZoom: 19,
          referrerPolicy: 'strict-origin-when-cross-origin',
        })
          .on('loading', () => {
            loaded = false
            if (active) setTiles('loading')
          })
          .on('tileload', () => {
            loaded = true
            if (active) setTiles('ready')
          })
          .on('load', () => {
            if (active)
              setTiles(loaded || target.querySelector('img.leaflet-tile-loaded') ? 'ready' : 'unavailable')
          })
          .addTo(view)
        pin.current = L.circleMarker([0, 0], {
          radius: 9,
          color: 'white',
          weight: 3,
          fillColor: '#9c0041',
          fillOpacity: 1,
          interactive: false,
        })
        view.on('click', ({ latlng }) => {
          // Zoom in gradually instead of dropping a street-level pin on a country-scale view.
          const chosen = latlng.wrap()
          if (view.getZoom() < 13) {
            view.setView(chosen, Math.min(14, view.getZoom() + 5))
            return
          }
          choose(formatPoint(chosen))
        })
        setReady(true)
      })
      .catch(() => {
        if (active) setTiles('unavailable')
      })
    return () => {
      active = false
      observer.disconnect()
      map.current?.remove()
      map.current = null
      pin.current = null
    }
  }, [initial, choose])

  const lat = point?.lat,
    lng = point?.lng
  useEffect(() => {
    const view = map.current
    if (!ready || !view || !pin.current) return
    if (lat == null || lng == null) {
      pin.current.remove()
      return
    }
    pin.current.setLatLng([lat, lng]).addTo(view)
    // Editing coordinates should not request map tiles for every keystroke.
    const timer = window.setTimeout(
      () => view.setView([lat, lng], Math.max(16, view.getZoom()), { animate: false }),
      350,
    )
    return () => window.clearTimeout(timer)
  }, [ready, lat, lng])
  return (
    <div>
      <div className={c.viewport}>
        <div className={c.map} dir="ltr" ref={host} aria-label="نقشهٔ انتخاب موقعیت شعبه" />
        {tiles === 'loading' && (
          <span role="status" className={c.loading}>
            در حال دریافت نقشه…
          </span>
        )}
      </div>
      {tiles === 'unavailable' && (
        <p role="status" className={s.subtle}>
          نقشه در دسترس نیست. مختصات را وارد کنید یا از موقعیت فعلی استفاده کنید.
        </p>
      )}
    </div>
  )
}

type Props = {
  branch: Branch
  busy: boolean
  close: () => void
  save: (location: BranchLocation | null) => void
}
export function LocationEditor({ branch, busy, close, save }: Props) {
  const [value, setValue] = useState(branch.location ? formatPoint(branch.location) : '')
  const [waiting, setWaiting] = useState(false)
  const [error, setError] = useState('')
  const [removing, setRemoving] = useState(false)
  const [checked, setChecked] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const issue = useId()
  const point = coordinates(value)
  const invalid = checked && !point
  const locating = useRef(0)
  useEffect(
    () => () => {
      locating.current++
    },
    [],
  )
  function locate() {
    const attempt = ++locating.current
    setError('')
    function unavailable() {
      if (attempt !== locating.current) return
      setWaiting(false)
      setError('موقعیت دریافت نشد. دسترسی مکان را بررسی کنید یا نقطه را روی نقشه بزنید.')
    }
    if (!navigator.geolocation) return unavailable()
    setWaiting(true)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (attempt !== locating.current) return
        setValue(formatPoint({ lat: coords.latitude, lng: coords.longitude }))
        setWaiting(false)
      },
      unavailable,
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }
  function submit(event: FormEvent) {
    event.preventDefault()
    if (busy || waiting) return
    if (!point) {
      setChecked(true)
      input.current?.focus()
      return
    }
    save(point)
  }
  return (
    <Dialog title={'موقعیت ' + branch.name} close={close} busy={busy}>
      <form onSubmit={submit} className={s.stack} noValidate>
        <div>
          <p>برای نزدیک‌تر شدن روی نقشه بزنید، سپس محل دقیق شعبه را انتخاب کنید.</p>
          <button className={s.textAction} type="button" disabled={waiting || busy} onClick={locate}>
            <Crosshair size={17} />
            {waiting ? 'در حال دریافت موقعیت…' : 'استفاده از موقعیت فعلی من'}
          </button>
          {error && (
            <span className={s.subtle} role="status">
              {error}
            </span>
          )}
        </div>
        <div inert={busy || waiting}>
          <BranchMap point={point} choose={setValue} />
        </div>
        <label className={s.field}>
          مختصات شعبه
          <AddressInput
            ref={input}
            value={value}
            autoComplete="off"
            dir="ltr"
            disabled={busy || waiting}
            onChange={(event) => setValue(event.target.value)}
            placeholder="35.7000, 51.4000"
            aria-invalid={invalid}
            aria-describedby={invalid ? issue : undefined}
          />
          <FieldError
            id={issue}
            message={
              invalid ? 'یک نقطه روی نقشه انتخاب کنید یا عرض و طول جغرافیایی را با ویرگول بنویسید.' : ''
            }
          />
        </label>
        <div className={s.actions}>
          <button className={s.primary + ' ' + s.grow} disabled={waiting || busy}>
            <MapPin size={16} />
            ذخیره موقعیت
          </button>
          {branch.location && (
            <button
              type="button"
              className={s.danger}
              onClick={() => setRemoving(true)}
              disabled={busy || waiting}
            >
              <Trash2 size={16} />
              حذف موقعیت
            </button>
          )}
        </div>
      </form>
      {removing && (
        <ConfirmDialog
          title="موقعیت شعبه حذف شود؟"
          description={'نقطهٔ «' + branch.name + '» از نقشه حذف می‌شود و نشانی متنی باقی می‌ماند.'}
          icon={Trash2}
          danger
          confirmLabel="حذف موقعیت"
          busy={busy}
          onCancel={() => setRemoving(false)}
          onConfirm={() => save(null)}
        />
      )}
    </Dialog>
  )
}
