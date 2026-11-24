/**
 * SOLO DESARROLLO. Servidor falso que publica un JWKS y emite una sesión de prueba, para que
 * `proxy.ts` (que valida el JWT con getClaims) deje pasar al navegador de pruebas sin un proyecto
 * real de Supabase. No implementa la base de datos: las consultas a /rest/v1 devuelven 404 y las
 * actions reales responden "vacío" (comportamiento documentado de los get*).
 *
 *   npx tsx scripts/dev/mock-supabase-auth.ts            # puerto 54321
 * Exporta `startMockAuth()` y `sessionCookie(role)` para scripts/dev/visual-check.ts.
 */
import { createServer, type Server } from 'node:http'
import { createPrivateKey, generateKeyPairSync, randomUUID, sign, type KeyObject } from 'node:crypto'

const b64u = (b: Buffer | string) => Buffer.from(b).toString('base64url')

export type MockAuth = { url: string; close: () => Promise<void>; cookie: (role: 'admin' | 'kiosk' | null) => { name: string; value: string } }

export async function startMockAuth(port = 54321): Promise<MockAuth> {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
  const kid = randomUUID()
  const jwk = { ...(publicKey.export({ format: 'jwk' }) as object), kid, alg: 'ES256', use: 'sig', key_ops: ['verify'] }
  const url = `http://127.0.0.1:${port}`

  const jwt = (priv: KeyObject, claims: Record<string, unknown>) => {
    const head = b64u(JSON.stringify({ alg: 'ES256', typ: 'JWT', kid }))
    const body = b64u(JSON.stringify(claims))
    const sig = sign('sha256', Buffer.from(`${head}.${body}`), { key: createPrivateKey(priv.export({ format: 'pem', type: 'pkcs8' })), dsaEncoding: 'ieee-p1363' })
    return `${head}.${body}.${b64u(sig)}`
  }

  const server: Server = createServer((req, res) => {
    const path = (req.url ?? '').split('?')[0]
    res.setHeader('content-type', 'application/json')
    if (path === '/auth/v1/.well-known/jwks.json') return void res.end(JSON.stringify({ keys: [jwk] }))
    res.statusCode = 404
    res.end(JSON.stringify({ code: 'MOCK', message: 'mock sin base de datos', details: null }))
  })
  await new Promise<void>((r) => server.listen(port, '127.0.0.1', r))

  const cookie: MockAuth['cookie'] = (role) => {
    const now = Math.floor(Date.now() / 1000)
    const sub = randomUUID()
    const claims = { iss: `${url}/auth/v1`, aud: 'authenticated', sub, role: 'authenticated', iat: now, exp: now + 86400, session_id: randomUUID(), app_metadata: role ? { role } : {}, user_metadata: {} }
    const access = jwt(privateKey, claims)
    const session = { access_token: access, refresh_token: 'mock', token_type: 'bearer', expires_in: 86400, expires_at: now + 86400, user: { id: sub, aud: 'authenticated', role: 'authenticated', app_metadata: claims.app_metadata, user_metadata: {}, created_at: new Date().toISOString() } }
    // @supabase/ssr: sb-<ref>-auth-token, con <ref> = primer segmento del host
    const ref = new URL(url).hostname.split('.')[0]
    return { name: `sb-${ref}-auth-token`, value: `base64-${b64u(JSON.stringify(session))}` }
  }

  return { url, cookie, close: () => new Promise((r) => server.close(() => r())) }
}

if (process.argv[1]?.endsWith('mock-supabase-auth.ts')) {
  startMockAuth().then((m) => console.log(`mock auth en ${m.url}`))
}
