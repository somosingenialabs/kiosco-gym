'use client'

import { useFormStatus } from 'react-dom'
import { Button } from '@/components/ui/Button'

export function SubmitButton() {
  const { pending } = useFormStatus()
  return (
    <Button type="submit" variant="primary" size="xl" loading={pending} className="w-full text-base! font-semibold uppercase tracking-[0.16em]">
      Entrar
    </Button>
  )
}
