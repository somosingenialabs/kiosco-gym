import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import type { Database } from '@/types/database'
import { getSupabasePublishableKey, getSupabaseUrl } from '@/lib/env'

/**
 * Next 16: `proxy.ts` reemplaza a `middleware.ts`.
 * 1) Refresca la sesión de Supabase en cada request (y reescribe las cookies).
 * 2) Sin sesión -> /login.
 * 3) /admin/* exige app_metadata.role = 'admin'.
 * Es una verificación optimista: la autorización real está en las actions, las funciones SQL y RLS.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request })

  const supabase = createServerClient<Database>(getSupabaseUrl(), getSupabasePublishableKey(), {
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
        response = NextResponse.next({ request })
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
        Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value))
      },
    },
  })

  // getClaims() valida la firma del JWT (y refresca el token si venció).
  const { data } = await supabase.auth.getClaims()
  const claims = data?.claims
  const rawRole = (claims?.app_metadata as { role?: unknown } | undefined)?.role
  const role = rawRole === 'admin' || rawRole === 'kiosk' ? rawRole : null
  const { pathname } = request.nextUrl

  const redirectTo = (path: string) => {
    const url = request.nextUrl.clone()
    url.pathname = path
    url.search = ''
    const redirect = NextResponse.redirect(url)
    // conservar cookies/headers de sesión refrescados
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c))
    response.headers.forEach((value, key) => {
      if (key.toLowerCase() === 'cache-control' || key === 'expires' || key === 'pragma') redirect.headers.set(key, value)
    })
    return redirect
  }

  // SOLO DESARROLLO: con DEMO_MODE=1 las rutas /dev/* (demo en memoria) no exigen sesión.
  // Nunca aplica en producción; /kiosk, /admin/* y el resto siguen exigiendo sesión.
  if (
    process.env.NODE_ENV !== 'production' &&
    process.env.DEMO_MODE === '1' &&
    (pathname === '/dev' || pathname.startsWith('/dev/'))
  ) {
    return response
  }

  // En producción /dev/* no existe: 404 también sin sesión (la página además llama a notFound()).
  if (process.env.NODE_ENV === 'production' && (pathname === '/dev' || pathname.startsWith('/dev/'))) {
    return new NextResponse(null, { status: 404 })
  }

  if (pathname === '/login') {
    // Con sesión y rol válido no tiene sentido mostrar el login.
    return claims && role ? redirectTo('/kiosk') : response
  }

  if (!claims) return redirectTo('/login')
  if (!role) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    url.search = '?error=norole'
    return NextResponse.redirect(url)
  }
  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    if (role !== 'admin') return redirectTo('/kiosk')
  }

  return response
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|manifest\\.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)'],
}
