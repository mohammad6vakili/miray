import { useEffect, useRef, useState } from 'react'

export function useCopyAddress(address: string) {
  const text = useRef<HTMLElement>(null)
  const [status, setStatus] = useState<'copied' | 'manual'>()
  const timer = useRef<number>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  async function copy() {
    window.clearTimeout(timer.current)
    try {
      await navigator.clipboard.writeText('https://' + address)
      setStatus('copied')
      timer.current = window.setTimeout(() => setStatus(undefined), 2500)
    } catch {
      // Manual copy remains available when clipboard permission is denied.
      if (text.current) window.getSelection()?.selectAllChildren(text.current)
      setStatus('manual')
    }
  }
  return { text, copy, copied: status === 'copied', fallback: status === 'manual' }
}
