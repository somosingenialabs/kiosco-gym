'use client'

import { useId, useRef, useState } from 'react'
import { cn } from '@/lib/cn'
import { resizeToWebp, validateImageFile } from '@/lib/image'
import { Button } from '@/components/ui/Button'
import { CameraIcon, ImageIcon, TrashIcon } from '@/components/ui/icons'
import { ProductImage } from '@/components/ui/ProductImage'
import { Spinner } from '@/components/ui/Spinner'
import type { Category } from '@/types/domain'

type Props = {
  previewUrl: string | null
  category: Category
  /** Estado de la subida, controlado por el formulario. */
  status: 'idle' | 'uploading'
  /** Foto procesada (WebP, máx. 800 px) lista para subir. */
  onReady: (blob: Blob) => void
  onRemove: () => void
  error?: string | null
  /** Avisa si se está procesando una foto (el formulario no debe guardarse hasta que termine). */
  onProcessingChange?: (processing: boolean) => void
}

export function ImageUploader({ previewUrl, category, status, onReady, onRemove, error, onProcessingChange }: Props) {
  const id = useId()
  const fileRef = useRef<HTMLInputElement>(null)
  const cameraRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [localError, setLocalError] = useState<string | null>(null)

  async function handleFile(file: File | undefined) {
    if (!file) return
    setLocalError(null)
    const problem = validateImageFile(file)
    if (problem) return setLocalError(problem)
    setProcessing(true)
    onProcessingChange?.(true)
    try {
      onReady(await resizeToWebp(file))
    } catch (e) {
      setLocalError(e instanceof Error ? e.message : 'No pudimos leer esa imagen. Probá con otra foto.')
    } finally {
      setProcessing(false)
      onProcessingChange?.(false)
    }
  }

  const shownError = localError ?? error
  const busy = processing || status === 'uploading'

  return (
    <div>
      <p className="mb-1.5 text-sm font-semibold text-muted">Foto del producto</p>
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          void handleFile(e.dataTransfer.files[0])
        }}
        className={cn('relative rounded-card border border-dashed p-2 transition-colors', dragging ? 'border-volt bg-volt/10' : 'border-line')}
      >
        <ProductImage src={previewUrl} alt="Vista previa de la foto" category={category} sizes="200px" className="mx-auto w-full max-w-48" />
        {busy ? (
          <div className="absolute inset-0 grid place-items-center rounded-card bg-ink/70" role="status">
            <p className="flex items-center gap-2 font-semibold">
              <Spinner />
              {status === 'uploading' ? 'Subiendo imagen…' : 'Procesando imagen…'}
            </p>
          </div>
        ) : null}
        <p className="mt-2 text-center text-xs text-muted">Arrastrá una foto acá, o elegila abajo. Se reduce a 800 px y se convierte a WebP.</p>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button onClick={() => fileRef.current?.click()} disabled={busy}>
          <ImageIcon className="size-5" />
          {previewUrl ? 'Cambiar foto' : 'Elegir foto'}
        </Button>
        <Button className="hidden pointer-coarse:inline-flex" onClick={() => cameraRef.current?.click()} disabled={busy}>
          <CameraIcon className="size-5" />
          Cámara
        </Button>
        {previewUrl ? (
          <Button variant="ghost" onClick={onRemove} disabled={busy} className="text-muted hover:text-danger">
            <TrashIcon className="size-5" />
            Quitar
          </Button>
        ) : null}
      </div>
      <input
        ref={fileRef}
        id={`${id}-file`}
        type="file"
        accept="image/*"
        className="sr-only"
        tabIndex={-1}
        aria-label="Elegir archivo de imagen"
        onChange={(e) => {
          void handleFile(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        tabIndex={-1}
        aria-label="Sacar una foto con la cámara"
        onChange={(e) => {
          void handleFile(e.target.files?.[0])
          e.target.value = ''
        }}
      />
      {shownError ? (
        <p role="alert" className="mt-1.5 text-sm font-medium text-danger">
          {shownError}
        </p>
      ) : null}
    </div>
  )
}
