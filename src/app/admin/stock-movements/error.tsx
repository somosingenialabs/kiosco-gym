'use client'

import { ErrorView } from '@/components/shared/ErrorView'

export default function SectionError({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorView error={error} retry={retry} title="No se pudo cargar los movimientos" />
}
