'use client'

import { useEffect, useRef, useState } from 'react'

/** Movimiento mínimo para que cuente como arrastre y no como clic. */
const DRAG_THRESHOLD = 6

/**
 * Fila que se desliza en horizontal. En pantallas táctiles alcanza con el scroll nativo; con mouse se suma
 * arrastrar y usar la rueda. `edges` indica hacia qué lados queda contenido oculto.
 */
export function useDragScroll<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [edges, setEdges] = useState({ left: false, right: false })

  useEffect(() => {
    const el = ref.current
    if (!el) return
    let drag: { x: number; left: number; moved: boolean } | null = null
    let blockClick = false

    const measure = () => {
      const left = el.scrollLeft > 1
      const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 1
      setEdges((e) => (e.left === left && e.right === right ? e : { left, right }))
    }
    const onDown = (e: PointerEvent) => {
      blockClick = false
      if (e.pointerType === 'mouse' && e.button === 0) drag = { x: e.clientX, left: el.scrollLeft, moved: false }
    }
    const onMove = (e: PointerEvent) => {
      if (!drag) return
      const dx = e.clientX - drag.x
      if (Math.abs(dx) > DRAG_THRESHOLD) drag.moved = true
      if (drag.moved) el.scrollLeft = drag.left - dx
    }
    const onUp = () => {
      blockClick = drag?.moved ?? false
      drag = null
    }
    // Soltar después de arrastrar no elige la categoría que quedó bajo el mouse
    const onClick = (e: MouseEvent) => {
      if (!blockClick) return
      blockClick = false
      e.preventDefault()
      e.stopPropagation()
    }
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return
      const before = el.scrollLeft
      el.scrollLeft += e.deltaY
      if (el.scrollLeft !== before) e.preventDefault()
    }

    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    for (const child of el.children) observer.observe(child)
    el.addEventListener('scroll', measure, { passive: true })
    el.addEventListener('pointerdown', onDown)
    el.addEventListener('click', onClick, true)
    el.addEventListener('wheel', onWheel, { passive: false })
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    return () => {
      observer.disconnect()
      el.removeEventListener('scroll', measure)
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('click', onClick, true)
      el.removeEventListener('wheel', onWheel)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
  }, [])

  return { ref, edges }
}
