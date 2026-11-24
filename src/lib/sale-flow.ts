/**
 * Orquestación del cobro, independiente de React:
 * - un saleGroupId por intento de cobro, reutilizado en los reintentos y renovado solo tras una venta exitosa;
 * - guarda síncrona contra doble toque (una sola llamada a registerSale en curso);
 * - traducción de ActionResult a resultados que la UI sabe mostrar.
 */
import type { ActionResult, ErrorCode, PaymentMethod, RegisterSaleInput } from '@/types/domain'

export type RegisterSaleFn = (input: RegisterSaleInput) => Promise<ActionResult<{ saleGroupId: string; total: number }>>

/** A quién se le cobra: un medio de pago (venta común) o un empleado (venta al personal a cuenta). */
export type SaleTarget = PaymentMethod | { staffMemberId: string }

export type SaleOutcome =
  | { kind: 'success'; saleGroupId: string; total: number }
  | { kind: 'insufficient_stock'; productId: string; availableStock: number; message: string }
  | { kind: 'no_cash_session'; message: string }
  | { kind: 'cost_not_set'; productId: string; message: string }
  | { kind: 'staff_not_found'; message: string }
  | { kind: 'retryable'; message: string }
  | { kind: 'rejected'; code: ErrorCode; message: string }
  | { kind: 'busy' }

export const NETWORK_ERROR_MESSAGE = 'No pudimos conectar con el servidor. Revisá la conexión y reintentá: el carrito no se perdió.'

export function createSaleSession(deps: { registerSale: RegisterSaleFn; newId?: () => string }) {
  const newId = deps.newId ?? (() => crypto.randomUUID())
  let saleGroupId: string | null = null
  let inFlight = false

  return {
    /** Se llama al abrir el diálogo de cobro: genera el id si no hay uno vigente. */
    begin(): string {
      if (!saleGroupId) saleGroupId = newId()
      return saleGroupId
    },
    get saleGroupId() {
      return saleGroupId
    },
    get inFlight() {
      return inFlight
    },
    /** Descarta el id vigente (cambió el modo o el empleado: el próximo cobro es otro intento). */
    reset() {
      if (!inFlight) saleGroupId = null
    },
    async submit(items: { productId: string; quantity: number }[], target: SaleTarget): Promise<SaleOutcome> {
      if (inFlight) return { kind: 'busy' }
      inFlight = true
      try {
        const id = (saleGroupId ??= newId())
        let res: Awaited<ReturnType<RegisterSaleFn>>
        try {
          res =
            typeof target === 'string'
              ? await deps.registerSale({ saleGroupId: id, saleType: 'regular', paymentMethod: target, items })
              : await deps.registerSale({ saleGroupId: id, saleType: 'staff', staffMemberId: target.staffMemberId, items })
        } catch {
          // Error de red / excepción del transporte: el servidor pudo o no haber registrado la venta.
          // Se conserva el mismo id para que el reintento sea idempotente.
          return { kind: 'retryable', message: NETWORK_ERROR_MESSAGE }
        }
        if (res.ok) {
          saleGroupId = null // renovación: la próxima venta usa un id nuevo
          return { kind: 'success', saleGroupId: res.data.saleGroupId, total: res.data.total }
        }
        const e = res.error
        switch (e.code) {
          case 'INSUFFICIENT_STOCK':
            if (e.productId !== undefined && e.availableStock !== undefined) {
              return { kind: 'insufficient_stock', productId: e.productId, availableStock: e.availableStock, message: e.message }
            }
            return { kind: 'rejected', code: e.code, message: e.message }
          case 'PRODUCT_NOT_FOUND':
            if (e.productId !== undefined) {
              return { kind: 'insufficient_stock', productId: e.productId, availableStock: 0, message: e.message }
            }
            return { kind: 'rejected', code: e.code, message: e.message }
          case 'NO_OPEN_CASH_SESSION':
            return { kind: 'no_cash_session', message: e.message }
          case 'COST_NOT_SET':
            if (e.productId !== undefined) return { kind: 'cost_not_set', productId: e.productId, message: e.message }
            return { kind: 'rejected', code: e.code, message: e.message }
          case 'STAFF_NOT_FOUND':
            return { kind: 'staff_not_found', message: e.message }
          case 'UNKNOWN':
            return { kind: 'retryable', message: e.message }
          default:
            return { kind: 'rejected', code: e.code, message: e.message }
        }
      } finally {
        inFlight = false
      }
    },
  }
}
