import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type KeyboardEvent,
  type PointerEvent,
  type SetStateAction,
} from 'react'
import { dimensions, transformCrop, type Crop, type Point } from '@/lib/photoCrop'
import type { Photo } from '@/lib/thumbnail'
import s from './PhotoEditor.module.css'

type Picture = { source: Photo; crop: Crop }

export function CropImage({ source, crop }: Picture) {
  const { width, height } = dimensions(source, crop)
  return (
    <img
      alt=""
      draggable={false}
      src={source.image.src}
      className={s.picture}
      style={{
        width: width * 100 + '%',
        height: height * 100 + '%',
        left: (0.5 + crop.x) * 100 + '%',
        top: (0.5 + crop.y) * 100 + '%',
        transform:
          'translate(-50%, -50%) scaleX(' + (crop.mirrored ? -1 : 1) + ') rotate(' + crop.turns * 90 + 'deg)',
      }}
    />
  )
}

function position(frame: HTMLElement, event: { clientX: number; clientY: number }) {
  const rect = frame.getBoundingClientRect()
  return {
    x: (event.clientX - rect.left) / rect.width - 0.5,
    y: (event.clientY - rect.top) / rect.height - 0.5,
  }
}

function gesture(points: Map<number, Point>) {
  const [first, second] = points.values()
  if (!second) return { centre: first, distance: 1 }
  return {
    centre: { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 },
    distance: Math.max(0.01, Math.hypot(first.x - second.x, first.y - second.y)),
  }
}

type Props = Picture & {
  setCrop: Dispatch<SetStateAction<Crop>>
  disabled: boolean
}

export function CropStage({ source, crop, setCrop, disabled }: Props) {
  const stage = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const pointers = useRef(new Map<number, Point>())
  const [dragging, setDragging] = useState(false)

  useEffect(() => {
    const node = stage.current!
    function wheel(event: WheelEvent) {
      if (disabled || !event.deltaY) return
      event.preventDefault()
      const anchor = position(frame.current!, event)
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : 1)
      const factor = Math.exp(-delta * (event.ctrlKey ? 0.01 : 0.002))
      setCrop((current) => transformCrop(source, current, current.zoom * factor, anchor))
    }
    node.addEventListener('wheel', wheel, { passive: false })
    return () => node.removeEventListener('wheel', wheel)
  }, [source, disabled, setCrop])

  function start(event: PointerEvent<HTMLDivElement>) {
    if (disabled || event.button !== 0 || pointers.current.size >= 2) return
    event.currentTarget.setPointerCapture(event.pointerId)
    pointers.current.set(event.pointerId, position(frame.current!, event))
    setDragging(true)
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const active = pointers.current
    if (disabled || !active.has(event.pointerId)) return
    const before = gesture(active)
    active.set(event.pointerId, position(frame.current!, event))
    const after = gesture(active)
    const ratio = after.distance / before.distance
    setCrop((current) => transformCrop(source, current, current.zoom * ratio, before.centre, after.centre))
  }

  function end(event: PointerEvent<HTMLDivElement>) {
    pointers.current.delete(event.pointerId)
    if (!pointers.current.size) setDragging(false)
  }

  function keyDown(event: KeyboardEvent) {
    if (disabled || event.ctrlKey || event.altKey || event.metaKey) return
    const step = event.shiftKey ? 0.1 : 0.02
    const x = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0
    const y = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0
    const zoom = event.key === '+' || event.key === '=' ? 0.1 : event.key === '-' ? -0.1 : 0
    if (!x && !y && !zoom) return
    event.preventDefault()
    setCrop((current) => transformCrop(source, current, current.zoom + zoom, undefined, { x, y }))
  }

  return (
    <div
      className={s.stage}
      dir="ltr"
      ref={stage}
      role="group"
      aria-label="کادر عکس، با کلیدهای جهت‌دار جابه‌جا کنید و با مثبت و منفی اندازه را تغییر دهید"
      tabIndex={disabled ? -1 : 0}
      data-dragging={dragging}
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={end}
      onLostPointerCapture={end}
      onPointerCancel={end}
      onKeyDown={keyDown}
      onDoubleClick={(event) => {
        if (disabled) return
        const point = position(frame.current!, event)
        setCrop((current) => transformCrop(source, current, current.zoom > 1 ? 1 : 2, point))
      }}
    >
      <div className={s.frame} ref={frame}>
        <CropImage source={source} crop={crop} />
        <div className={s.mask} />
      </div>
    </div>
  )
}
