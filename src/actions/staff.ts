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
import { fail, fromDbError, ok } from '@/lib/errors'
import {
  mapStaffAccounts,
  mapStaffMember,
  mapStaffSettlement,
  mapStaffSettlementJson,
  STAFF_MEMBER_COLUMNS,
  STAFF_SETTLEMENT_SELECT,
} from '@/lib/mappers'
import {
  setActiveSchema,
  staffMemberInputSchema,
  staffSettlementInputSchema,
  staffSettlementsFilterSchema,
  uuidSchema,
} from '@/lib/validation'
import type { ActionResult, StaffAccount, StaffMember, StaffSettlement } from '@/types/domain'

const NOT_FOUND = 'El empleado no existe.'

/**
 * Empleados por nombre. Kiosk y admin ven solo los activos; includeInactive solo lo respeta
 * para admin (la RLS de la base también lo impone). Nunca lanza.
 */
export async function getStaffMembers(opts?: { includeInactive?: boolean }): Promise<StaffMember[]> {
  return guardedRead('getStaffMembers', [], async () => {
    const auth = await getAuthContext(['kiosk', 'admin'])
    if (!auth) return []
    const onlyActive = !(opts?.includeInactive === true && auth.role === 'admin')
    const rows = await fetchAll((from, to) => {
      let q = auth.supabase.from('staff_members').select(STAFF_MEMBER_COLUMNS).order('full_name').order('id')
      if (onlyActive) q = q.eq('is_active', true)
      return q.range(from, to)
    })
    return rows.map(mapStaffMember)
  })
}

export async function createStaffMember(input: { fullName: string }): Promise<ActionResult<StaffMember>> {
  return guarded('createStaffMember', async () => {
    const auth = await getAuthContext(['admin'])
    if (!auth) return unauthorized()
    const parsed = staffMemberInputSchema.safeParse(input)
    if (!parsed.success) return validationFail(parsed.error)

    const { data, error } = await auth.supabase
      .from('staff_members')
      .insert({ full_name: parsed.data.fullName })
      .select(STAFF_MEMBER_COLUMNS)
      .single()
    if (error) return fromDbError(error, 'createStaffMember')

    revalidate(ROUTES.staff, ROUTES.kiosk)
    return ok(mapStaffMember(data))
  })
}

export async function updateStaffMember(id: string, input: { fullName: string }): Promise<ActionResult<StaffMember>> {
  return guarded('updateStaffMember', async () => {
    const auth = await getAuthContext(['admin'])
    if (!auth) return unauthorized()
    const idParsed = uuidSchema.safeParse(id)
    if (!idParsed.success) return validationFail(idParsed.error)
    const parsed = staffMemberInputSchema.safeParse(input)
    if (!parsed.success) return validationFail(parsed.error)

    const { data, error } = await auth.supabase
      .from('staff_members')
      .update({ full_name: parsed.data.fullName })
      .eq('id', id)
      .select(STAFF_MEMBER_COLUMNS)
      .maybeSingle()
    if (error) return fromDbError(error, 'updateStaffMember')
    if (!data) return fail('STAFF_NOT_FOUND', NOT_FOUND)

    revalidate(ROUTES.staff, ROUTES.kiosk, ROUTES.sales)
    return ok(mapStaffMember(data))
  })
}

/** Desactiva (false) o reactiva (true) un empleado. No se borran: conservan historial y saldo. */
export async function setStaffMemberActive(id: string, isActive: boolean): Promise<ActionResult<StaffMember>> {
  return guarded('setStaffMemberActive', async () => {
    const auth = await getAuthContext(['admin'])
    if (!auth) return unauthorized()
    const parsed = setActiveSchema.safeParse({ id, isActive })
    if (!parsed.success) return validationFail(parsed.error)

    const { data, error } = await auth.supabase
      .from('staff_members')
      .update({ is_active: parsed.data.isActive })
      .eq('id', parsed.data.id)
      .select(STAFF_MEMBER_COLUMNS)
      .maybeSingle()
    if (error) return fromDbError(error, 'setStaffMemberActive')
    if (!data) return fail('STAFF_NOT_FOUND', NOT_FOUND)

    revalidate(ROUTES.staff, ROUTES.kiosk)
    return ok(mapStaffMember(data))
  })
}

/** Consumido, saldado y saldo de cada empleado (activo o no). Solo admin. */
export async function getStaffAccounts(): Promise<StaffAccount[]> {
  return guardedRead('getStaffAccounts', [], async () => {
    const auth = await getAuthContext(['admin'])
    if (!auth) return []
    const { data, error } = await auth.supabase.rpc('staff_accounts')
    if (error) throw new Error(error.message)
    return mapStaffAccounts(data)
  })
}

/** Liquidaciones, más recientes primero. Solo admin. `from` y `to` inclusivos (ISO 8601). */
export async function getStaffSettlements(opts?: {
  staffMemberId?: string
  from?: string
  to?: string
}): Promise<StaffSettlement[]> {
  return guardedRead('getStaffSettlements', [], async () => {
    const auth = await getAuthContext(['admin'])
    if (!auth) return []
    const parsed = staffSettlementsFilterSchema.safeParse(opts)
    if (!parsed.success) return []
    const f = parsed.data ?? {}

    const rows = await fetchAll((a, b) => {
      let q = auth.supabase
        .from('staff_settlements')
        .select(STAFF_SETTLEMENT_SELECT)
        .order('created_at', { ascending: false })
        .order('id')
      if (f.staffMemberId) q = q.eq('staff_member_id', f.staffMemberId)
      if (f.from) q = q.gte('created_at', f.from)
      if (f.to) q = q.lte('created_at', f.to)
      return q.range(a, b)
    })
    return rows.map(mapStaffSettlement)
  })
}

/** Registra una liquidación (descuento de sueldo o pago). Es administrativa: no mueve la caja. */
export async function registerStaffSettlement(input: {
  staffMemberId: string
  amount: number
  note?: string
}): Promise<ActionResult<StaffSettlement>> {
  return guarded('registerStaffSettlement', async () => {
    const auth = await getAuthContext(['admin'])
    if (!auth) return unauthorized()
    const parsed = staffSettlementInputSchema.safeParse(input)
    if (!parsed.success) return validationFail(parsed.error)

    const { data, error } = await auth.supabase.rpc('register_staff_settlement', {
      p_staff_member_id: parsed.data.staffMemberId,
      p_amount: parsed.data.amount,
      p_note: parsed.data.note ?? null,
    })
    if (error) return fromDbError(error, 'registerStaffSettlement')

    revalidate(ROUTES.staff)
    return ok(mapStaffSettlementJson(data))
  })
}
