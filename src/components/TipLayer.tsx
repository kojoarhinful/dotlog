import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

type Tip = { label: string; keyName?: string; rect: DOMRect }

function tipOf(target: EventTarget | null): HTMLElement | null {
  return (target as HTMLElement | null)?.closest?.<HTMLElement>('[data-tip]') ?? null
}

/* one tooltip for the whole app. the portal keeps it out of scroll containers
   and dialogs, so nothing clips it. */
export function TipLayer() {
  const [tip, setTip] = useState<Tip | null>(null)
  const [at, setAt] = useState<{ left: number; top: number } | null>(null)
  const shown = useRef<HTMLElement | null>(null)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const open = (el: HTMLElement) => {
      if (!window.matchMedia('(hover: hover)').matches) return
      const label = el.dataset.tip
      if (!label) return
      shown.current = el
      setAt(null)
      setTip({
        label,
        keyName: el.dataset.key,
        rect: el.getBoundingClientRect(),
      })
    }

    const close = () => {
      shown.current = null
      setAt(null)
      setTip(null)
    }

    const onOver = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return
      const el = tipOf(event.target)
      if (!el || el === shown.current) return
      open(el)
    }

    const onOut = (event: PointerEvent) => {
      const el = shown.current
      if (!el) return
      const next = event.relatedTarget as Node | null
      if (next && el.contains(next)) return
      close()
    }

    const onFocus = (event: FocusEvent) => {
      const el = tipOf(event.target)
      if (el?.matches(':focus-visible')) open(el)
    }

    const onBlur = (event: FocusEvent) => {
      const el = shown.current
      if (!el) return
      const next = event.relatedTarget as Node | null
      if (next && el.contains(next)) return
      close()
    }

    document.addEventListener('pointerover', onOver)
    document.addEventListener('pointerout', onOut)
    document.addEventListener('focusin', onFocus)
    document.addEventListener('focusout', onBlur)
    document.addEventListener('pointerdown', close, true)
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)

    return () => {
      document.removeEventListener('pointerover', onOver)
      document.removeEventListener('pointerout', onOut)
      document.removeEventListener('focusin', onFocus)
      document.removeEventListener('focusout', onBlur)
      document.removeEventListener('pointerdown', close, true)
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
    }
  }, [])

  useLayoutEffect(() => {
    if (!tip || !box.current) return
    const size = box.current.getBoundingClientRect()
    const margin = 8
    let left = tip.rect.right - size.width
    left = Math.max(margin, Math.min(left, window.innerWidth - size.width - margin))
    let top = tip.rect.bottom + margin
    if (top + size.height > window.innerHeight - margin) {
      top = tip.rect.top - size.height - margin
    }
    setAt({ left, top: Math.max(margin, top) })
  }, [tip])

  if (!tip) return null

  return createPortal(
    <div
      ref={box}
      className={`tip-layer${at ? ' show' : ''}`}
      role="tooltip"
      style={at ? { left: at.left, top: at.top } : undefined}
    >
      <span className="tip-text">{tip.label}</span>
      {tip.keyName && <kbd>{tip.keyName}</kbd>}
    </div>,
    document.body,
  )
}
