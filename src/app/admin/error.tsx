'use client'

import { ErrorView } from '@/components/shared/ErrorView'

export default function AdminError({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorView error={error} retry={retry} title="No se pudo cargar Admin" />
}
