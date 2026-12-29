'use client'

import { useEffect, useRef, useState } from 'react'
import { Download, FileText, Paperclip, X } from 'lucide-react'
import { api, toast, type WalletAttachment } from '@/lib/api'
import { Skeleton } from './Skeleton'
import s from './WalletFile.module.css'

// Load private documents only on demand, through the caller's authenticated route.
export function WalletFile({ path, fileName }: { path: string; fileName: string }) {
  return <Attachment key={path} path={path} fileName={fileName} />
}

function Attachment({ path, fileName }: { path: string; fileName: string }) {
  const request = useRef<AbortController | null>(null)
  const [busy, setBusy] = useState(false)
  const [file, setFile] = useState<WalletAttachment>()
  useEffect(() => () => request.current?.abort(), [])

  async function load() {
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    try {
      const result = await api<WalletAttachment>(path, 'GET', undefined, controller.signal)
      if (!/^data:(image\/(png|jpeg|webp)|application\/pdf);base64,/.test(result.data)) {
        toast('این فایل قابل نمایش نیست.')
        return
      }
      setFile(result)
    } catch {
      // api has already reported errors through the active dialog's toast.
    } finally {
      request.current = null
      setBusy(false)
    }
  }

  return (
    <div className={s.card}>
      {file ? (
        <>
          {file.data.startsWith('data:image/') && (
            <img className={s.preview} alt={fileName} src={file.data} />
          )}
          <div className={s.row}>
            <FileText size={18} aria-hidden />
            <bdi title={fileName}>{fileName}</bdi>
            <a href={file.data} download={file.name}>
              <Download size={16} aria-hidden />
              دانلود
            </a>
            <button type="button" aria-label="بستن پیوست" onClick={() => setFile(undefined)}>
              <X size={17} />
            </button>
          </div>
        </>
      ) : (
        <button
          className={s.row}
          type="button"
          disabled={busy}
          onClick={load}
          aria-busy={busy}
          aria-label={busy ? 'در حال دریافت پیوست' : undefined}
        >
          <Paperclip size={17} aria-hidden />
          <bdi title={fileName}>{fileName}</bdi>
          <strong>{busy ? <Skeleton width={82} height={12} /> : 'مشاهده پیوست'}</strong>
        </button>
      )}
    </div>
  )
}
