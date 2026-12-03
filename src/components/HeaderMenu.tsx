import { useEffect, useRef, useState } from 'react'
import { Download, MoreVertical, RefreshCw, Upload, X } from 'lucide-react'

type Props = {
  refreshing: boolean
  done: number
  total: number
  canRefetch: boolean
  onRefetch: () => void
  onClone: () => void
  onPush: () => void
}

export function HeaderMenu({
  refreshing,
  done,
  total,
  canRefetch,
  onRefetch,
  onClone,
  onPush,
}: Props) {
  const [open, setOpen] = useState(false)
  const wrap = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return

    const close = (event: PointerEvent) => {
      if (!wrap.current?.contains(event.target as Node)) setOpen(false)
    }
    const hide = () => setOpen(false)
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }

    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', hide, true)
    window.addEventListener('resize', hide)

    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', hide, true)
      window.removeEventListener('resize', hide)
    }
  }, [open])

  const run = (action: () => void) => {
    setOpen(false)
    action()
  }

  return (
    <div className="header-menu-wrap" ref={wrap}>
      <button
        type="button"
        className="ghost small header-more"
        aria-label="More actions"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <MoreVertical size={16} />
      </button>

      {open && (
        <div className="header-menu" role="menu">
          <button
            type="button"
            role="menuitem"
            disabled={!canRefetch}
            onClick={() => run(onRefetch)}
          >
            {refreshing ? <X size={14} /> : <RefreshCw size={14} />}
            <span>{refreshing ? `Stop ${done}/${total}` : 'Refetch icons'}</span>
          </button>
          <button type="button" role="menuitem" onClick={() => run(onClone)}>
            <Download size={14} />
            <span>Clone</span>
          </button>
          <button type="button" role="menuitem" onClick={() => run(onPush)}>
            <Upload size={14} />
            <span>Push</span>
          </button>
        </div>
      )}
    </div>
  )
}
