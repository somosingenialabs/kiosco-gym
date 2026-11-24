import { closeCashSession, getCashSummary, openCashSession } from '@/actions/cash'
import { registerSale } from '@/actions/sales'
import { getStaffMembers } from '@/actions/staff'

/**
 * Acciones que usa el kiosco. Por defecto son las server actions reales; el modo demostración
 * (solo desarrollo, /dev/demo) inyecta versiones en memoria para poder probar la UI sin backend.
 */
export type KioskActions = {
  registerSale: typeof registerSale
  openCashSession: typeof openCashSession
  getCashSummary: typeof getCashSummary
  closeCashSession: typeof closeCashSession
  /** Empleados activos para la venta al personal. */
  getStaffMembers: typeof getStaffMembers
}

export const realKioskActions: KioskActions = { registerSale, openCashSession, getCashSummary, closeCashSession, getStaffMembers }
