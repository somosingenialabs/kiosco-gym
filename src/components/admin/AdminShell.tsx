import type { ReactNode } from 'react'
import Link from 'next/link'
import { signOut } from '@/actions/auth'
import { BrandSignature } from '@/components/ui/Brand'
import { LogoutIcon } from '@/components/ui/icons'
import { AdminNav } from './AdminNav'

/** Marco de Admin: menú (lateral en pantallas grandes, superior en chicas), volver al kiosco y salir. */
export function AdminShell({ children, forcePath, demo }: { children: ReactNode; forcePath?: string; demo?: boolean }) {
  const btn =
    'inline-flex min-h-touch items-center gap-2 rounded-full px-4 text-sm font-semibold transition active:scale-95'
  return (
    <div className="min-h-dvh xl:grid xl:grid-cols-[16rem_1fr]">
      <aside className="flex flex-col gap-3 border-b-2 border-line bg-panel pb-3 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-[max(0.75rem,env(safe-area-inset-top))] xl:sticky xl:top-0 xl:h-dvh xl:border-b-0 xl:border-r-2 xl:py-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <BrandSignature compact />
            <span className="rounded-full border border-line px-2.5 py-1 text-[max(0.7rem,10px)] font-semibold uppercase tracking-[0.2em] text-muted">Admin</span>
          </div>
          <Link href={demo ? '#' : '/kiosk'} className={`${btn} bg-panel-3 hover:bg-line xl:hidden`}>
            Volver al kiosco
          </Link>
        </div>
        <AdminNav forcePath={forcePath} />
        <div className="mt-auto hidden flex-col gap-2 xl:flex">
          <Link href={demo ? '#' : '/kiosk'} className={`${btn} justify-center bg-panel-3 hover:bg-line`}>
            ← Volver al kiosco
          </Link>
          {demo ? null : (
            <form action={signOut}>
              <button type="submit" className={`${btn} w-full justify-center text-muted hover:bg-panel-2 hover:text-fg`}>
                <LogoutIcon className="size-4" />
                Salir
              </button>
            </form>
          )}
        </div>
      </aside>
      <main className="min-w-0 pb-[max(1.25rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-5 xl:px-8 xl:pb-7 xl:pt-7">{children}</main>
    </div>
  )
}
