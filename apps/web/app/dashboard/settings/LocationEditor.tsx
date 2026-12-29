import { useEffect, useEffectEvent, useId, useRef, useState } from 'react'
import { Crosshair, LocateFixed, MapPin, RefreshCw, Trash2 } from 'lucide-react'
import type { DomEvent, Handler, LatLng, Map as LeafletMap, Marker } from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Skeleton, SkeletonGroup } from '@/components/Skeleton'
import type { Branch, BranchLocation } from '@/lib/api'
import { Dialog } from '../shared'
import s from '../dashboard.module.css'
import c from './LocationEditor.module.css'

const streetZoom = 17

// Leaflet 1.9.4 leaves some gesture callbacks queued after remove() deletes the map pane.
// Cancel only this editor's work, including a pinch still tracked on the document.
function cancelMapGestures(view: LeafletMap, pin: Marker, events: typeof DomEvent) {
  const wheel = view.scrollWheelZoom as Handler & { _timer?: number }
  const drag = pin.dragging as (Handler & { _panRequest?: number }) | undefined
  const touch = view.touchZoom as Handler & {
    _animRequest?: number
    _onTouchMove?: DomEvent.EventHandlerFn
    _onTouchEnd?: DomEvent.EventHandlerFn
  }
  if ('_animatingZoom' in view) view._animatingZoom = false
  window.clearTimeout(wheel._timer)
  if (drag?._panRequest != null) cancelAnimationFrame(drag._panRequest)
  if (touch._animRequest != null) cancelAnimationFrame(touch._animRequest)

  // Leaflet registers these on document, though its typings only accept HTMLElement.
  if (!touch._onTouchMove || !touch._onTouchEnd) return
  const target = document as unknown as HTMLElement
  events.off(target, 'touchmove', touch._onTouchMove, touch)
  events.off(target, 'touchend touchcancel', touch._onTouchEnd, touch)
}

function useBranchMap(point: BranchLocation | null, choose: (location: BranchLocation) => void) {
  const host = useRef<HTMLDivElement>(null)
  const map = useRef<{ view: LeafletMap; pin: Marker }>(null)
  const [tiles, setTiles] = useState<'loading' | 'ready' | 'unavailable'>('loading')
  const [attempt, setAttempt] = useState(0)
  const currentPoint = useEffectEvent(() => point)
  const select = useEffectEvent((position: LatLng) => {
    const { lat, lng } = position.wrap()
    choose({ lat, lng })
    map.current?.view.panInside(position, { paddingTopLeft: [24, 48], paddingBottomRight: [24, 26] })
  })

  useEffect(() => {
    const target = host.current!
    let active = true
    let view: LeafletMap | undefined
    const observer = new ResizeObserver(() => view?.invalidateSize())
    observer.observe(target)
    import('leaflet')
      .then((L) => {
        if (!active) return
        const initial = currentPoint()
        view = L.map(target, {
          minZoom: 3,
          // A fling otherwise schedules panBy on the next frame, even after the dialog closes.
          inertia: false,
          worldCopyJump: true,
          doubleClickZoom: false,
          zoomControl: false,
        }).setView(initial ?? [32.4, 53.6], initial ? streetZoom : 5)
        view.attributionControl.setPrefix(false)
        L.control.zoom({ zoomInTitle: 'بزرگ‌نمایی', zoomOutTitle: 'کوچک‌نمایی' }).addTo(view)
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
          maxZoom: 19,
          referrerPolicy: 'strict-origin-when-cross-origin',
        })
          .on('tileload', () => {
            if (active) setTiles('ready')
          })
          .on('load', () => {
            if (active && !target.querySelector('img.leaflet-tile-loaded')) setTiles('unavailable')
          })
          .addTo(view)

        const pin = L.marker(initial ?? [0, 0], {
          icon: L.divIcon({ className: c.pin, iconSize: [44, 52], iconAnchor: [22, 44] }),
          title: 'برای جابه‌جایی، نشانگر را بکشید',
          draggable: true,
          autoPan: true,
          keyboard: false,
        })
        view.once('unload', cancelMapGestures.bind(null, view, pin, L.DomEvent))
        pin.on('dragend', () => select(pin.getLatLng()))
        view.on('click', ({ latlng }) => select(latlng))
        view.on('keydown', ({ originalEvent }) => {
          if (!view || originalEvent.target !== target || originalEvent.key !== 'Enter') return
          originalEvent.preventDefault()
          select(view.getCenter())
        })
        if (initial) pin.addTo(view)
        map.current = { view, pin }
      })
      .catch(() => {
        if (active) setTiles('unavailable')
      })
    return () => {
      active = false
      observer.disconnect()
      view?.remove()
      map.current = null
    }
  }, [attempt])

  useEffect(() => {
    if (map.current && point) map.current.pin.setLatLng(point).addTo(map.current.view)
  }, [point])

  function focusOn(location: BranchLocation) {
    const view = map.current?.view
    if (view) view.setView(location, Math.max(streetZoom, view.getZoom()))
  }
  function retry() {
    setTiles('loading')
    setAttempt((n) => n + 1)
  }
  return { host, tiles, focusOn, retry }
}

type Props = {
  branch: Branch
  busy: boolean
  close: () => void
  save: (location: BranchLocation | null) => void
}
export function LocationEditor({ branch, busy, close, save }: Props) {
  const [point, setPoint] = useState(branch.location)
  const [waiting, setWaiting] = useState(false)
  const [error, setError] = useState('')
  const [removing, setRemoving] = useState(false)
  const locating = useRef(0)
  const hint = useId()
  const { host, tiles, focusOn, retry } = useBranchMap(point, choose)

  useEffect(
    () => () => {
      locating.current++
    },
    [],
  )

  function choose({ lat, lng }: BranchLocation) {
    // A late device location must never replace a point the user has picked.
    locating.current++
    setWaiting(false)
    setError('')
    setPoint({ lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) })
  }

  function locate() {
    const attempt = ++locating.current
    setError('')
    function unavailable() {
      if (attempt !== locating.current) return
      setWaiting(false)
      setError('موقعیت دریافت نشد. دسترسی مکان را بررسی کنید یا محل شعبه را روی نقشه بزنید.')
    }
    if (!navigator.geolocation) return unavailable()
    setWaiting(true)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (attempt !== locating.current) return
        const location = { lat: coords.latitude, lng: coords.longitude }
        choose(location)
        focusOn(location)
      },
      unavailable,
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

  return (
    <Dialog title={'موقعیت ' + branch.name} close={close} busy={busy}>
      <div className={c.editor} inert={busy}>
        <p role="status">
          {point ? 'نشانگر را بکشید یا روی نقطهٔ دیگری بزنید.' : 'نقشه را بزرگ کنید و روی محل شعبه بزنید.'}
        </p>
        <div className={c.viewport}>
          <div
            className={c.map}
            dir="ltr"
            ref={host}
            role="region"
            aria-label="نقشهٔ انتخاب موقعیت شعبه"
            aria-describedby={hint}
            inert={tiles !== 'ready'}
          />
          <span hidden id={hint}>
            با کلیدهای جهت‌نما نقشه را حرکت دهید و با کلید Enter مرکز نقشه را انتخاب کنید.
          </span>
          {tiles === 'loading' && (
            <SkeletonGroup className={c.loading} label="در حال دریافت نقشه">
              <Skeleton height="100%" radius={16} />
            </SkeletonGroup>
          )}
          {tiles === 'unavailable' && (
            <div className={c.offline}>
              <span role="status">نقشه در دسترس نیست.</span>
              <button className={s.secondary} type="button" onClick={retry}>
                <RefreshCw size={16} />
                تلاش دوباره
              </button>
            </div>
          )}
        </div>
        <div className={c.tools}>
          <button
            className={s.textAction}
            type="button"
            disabled={waiting}
            onClick={locate}
            aria-busy={waiting}
            aria-label={waiting ? 'در حال دریافت موقعیت من' : undefined}
          >
            <Crosshair size={18} />
            {waiting ? <Skeleton width="4.5em" /> : 'موقعیت من'}
          </button>
          {point && tiles === 'ready' && (
            <button className={s.textAction} type="button" onClick={() => focusOn(point)}>
              <LocateFixed size={18} />
              نمایش نشانگر
            </button>
          )}
        </div>
        {error && (
          <span className={s.subtle} role="status">
            {error}
          </span>
        )}
        <div className={s.actions + ' ' + c.actions}>
          <button
            type="button"
            className={s.primary + ' ' + s.grow}
            disabled={!point || waiting || busy}
            onClick={() => point && save(point)}
          >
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
      </div>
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
