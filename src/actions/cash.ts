'use server'

import {
  fetchAll,
  getAuthContext,
  guarded,
  guardedRead,
  revalidate,
  ROUTES,
  unauthorized,
  validationFail,
} from '@/lib/action-utils'
import { fromDbError, ok } from '@/lib/errors'
import {
  CASH_SESSION_COLUMNS,
  mapCashSession,
  mapCashSummary,
  mapCloseResult,
} from '@/lib/mappers'
import { closeCashSchema, dateRangeSchema, openCashSchema, uuidSchema } from '@/lib/validation'
import type { ActionResult, CashSession, CashSummary } from '@/types/domain'

/** La caja abierta (hay a lo sumo una) o null. */
export async function getOpenCashSession(): Promise<CashSession | null> {
  return guardedRead<CashSession | null>('getOpenCashSession', null, async () => {
    const auth = await getAuthContext(['kiosk', 'admin'])
    if (!auth) return null
    const { data, error } = await auth.supabase
      .from('cash_sessions')
      .select(CASH_SESSION_COLUMNS)
      .eq('status', 'open')
      .maybeSingle()
    if (error) throw new Error(error.message)
    return data ? mapCashSession(data) : null
  })
}

export async function openCashSession(input: { openingCash: number }): Promise<ActionResult<CashSession>> {
  return guarded('openCashSession', async () => {
    const auth = await getAuthContext(['kiosk', 'admin'])
    if (!auth) return unauthorized()
    const parsed = openCashSchema.safeParse(input)
    if (!parsed.success) return validationFail(parsed.error)

    const { data, error } = await auth.supabase.rpc('open_cash_session', {
      p_opening_cash: parsed.data.openingCash,
    })
    if (error) return fromDbError(error, 'openCashSession')

    revalidate(ROUTES.kiosk, ROUTES.cash)
    return ok(mapCashSession(data))
  })
}

/**
 * Resumen de una caja. Sin id: la abierta (kiosk y admin). Con id: solo admin puede consultar
 * cajas que no sean la abierta (lo impone la función SQL).
 */
export async function getCashSummary(sessionId?: string): Promise<ActionResult<CashSummary>> {
  return guarded('getCashSummary', async () => {
    const auth = await getAuthContext(['kiosk', 'admin'])
    if (!auth) return unauthorized()
    if (sessionId !== undefined) {
      const idParsed = uuidSchema.safeParse(sessionId)
      if (!idParsed.success) return validationFail(idParsed.error)
    }

    const { data, error } = await auth.supabase.rpc('cash_session_summary', {
      p_session_id: sessionId ?? null,
    })
    if (error) return fromDbError(error, 'getCashSummary')
    return ok(mapCashSummary(data))
  })
}

/** Cierra la caja abierta: calcula y guarda expected_cash y difference de forma definitiva. */
export async function closeCashSession(input: {
  countedCash: number
  notes?: string
}): Promise<ActionResult<{ session: CashSession; summary: CashSummary }>> {
  return guarded('closeCashSession', async () => {
    const auth = await getAuthContext(['kiosk', 'admin'])
    if (!auth) return unauthorized()
    const parsed = closeCashSchema.safeParse(input)
    if (!parsed.success) return validationFail(parsed.error)

    const { data, error } = await auth.supabase.rpc('close_cash_session', {
      p_counted_cash: parsed.data.countedCash,
      p_notes: parsed.data.notes ?? null,
    })
    if (error) return fromDbError(error, 'closeCashSession')

    revalidate(ROUTES.kiosk, ROUTES.cash)
    return ok(mapCloseResult(data))
  })
}

/** Historial de cajas (solo admin), más recientes primero. Filtra por opened_at; extremos inclusivos. */
export async function getCashSessions(opts?: { from?: string; to?: string }): Promise<CashSession[]> {
  return guardedRead('getCashSessions', [], async () => {
    const auth = await getAuthContext(['admin'])
    if (!auth) return []
    const parsed = dateRangeSchema.safeParse(opts)
    if (!parsed.success) return []
    const range = parsed.data ?? {}

    const rows = await fetchAll((a, b) => {
      let q = auth.supabase
        .from('cash_sessions')
        .select(CASH_SESSION_COLUMNS)
        .order('opened_at', { ascending: false })
        .order('id')
      if (range.from) q = q.gte('opened_at', range.from)
      if (range.to) q = q.lte('opened_at', range.to)
      return q.range(a, b)
    })
    return rows.map(mapCashSession)
  })
}
