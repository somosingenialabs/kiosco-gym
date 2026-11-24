import type { ActionResult, ErrorCode } from '@/types/domain'

type ErrorBody = Extract<ActionResult<never>, { ok: false }>['error']

export function fail(
  code: ErrorCode,
  message: string,
  extra?: { productId?: string; availableStock?: number },
): { ok: false; error: ErrorBody } {
  return { ok: false, error: { code, message, ...extra } }
}

export function ok<T>(data: T): { ok: true; data: T } {
  return { ok: true, data }
}

export const UNAUTHORIZED_MESSAGE = 'No tenés permisos para realizar esta operación.'
export const UNKNOWN_MESSAGE = 'Ocurrió un error inesperado. Probá de nuevo.'

type PgLikeError = { code?: string; message?: string; details?: string | null; hint?: string | null }

const KNOWN: ReadonlySet<string> = new Set([
  'INSUFFICIENT_STOCK',
  'PRODUCT_NOT_FOUND',
  'VALIDATION',
  'UNAUTHORIZED',
  'NO_OPEN_CASH_SESSION',
  'CASH_SESSION_ALREADY_OPEN',
  'COST_NOT_SET',
  'STAFF_NOT_FOUND',
])

// Mensaje de respaldo cuando la base no envía uno
const FALLBACK_MESSAGES: Partial<Record<string, string>> = {
  COST_NOT_SET: 'El producto no tiene costo cargado.',
  STAFF_NOT_FOUND: 'El empleado no existe o está inactivo.',
}

/**
 * Convierte un error de Supabase/Postgres en un ActionResult de error.
 * Las funciones SQL lanzan: MESSAGE = código, DETAIL = JSON {code,message,product_id,available_stock}.
 */
export function fromDbError(error: PgLikeError, context: string): { ok: false; error: ErrorBody } {
  const code = error.message?.trim() ?? ''

  if (KNOWN.has(code)) {
    let detail: { message?: string; product_id?: string; product_name?: string; available_stock?: number } = {}
    try {
      detail = error.details ? JSON.parse(error.details) : {}
    } catch {
      /* detalle no es JSON: se ignora */
    }
    const extra = {
      ...(typeof detail.product_id === 'string' ? { productId: detail.product_id } : {}),
      ...(typeof detail.available_stock === 'number' ? { availableStock: detail.available_stock } : {}),
    }
    let message = detail.message ?? FALLBACK_MESSAGES[code] ?? UNKNOWN_MESSAGE
    if (code === 'INSUFFICIENT_STOCK' && typeof detail.available_stock === 'number') {
      const name = detail.product_name ? ` de "${detail.product_name}"` : ''
      message =
        detail.available_stock === 0
          ? `No hay stock${name}.`
          : `Stock insuficiente${name}: quedan ${detail.available_stock}.`
    }
    return fail(code as ErrorCode, message, extra)
  }

  // Errores de Postgres/PostgREST fuera del contrato
  switch (error.code) {
    case '42501': // insufficient_privilege (incluye RLS)
    case 'PGRST301': // JWT inválido / vencido
    case 'PGRST302':
      return fail('UNAUTHORIZED', UNAUTHORIZED_MESSAGE)
    case '23514': // check_violation
    case '22P02': // invalid_text_representation
    case '22003': // numeric_value_out_of_range
    case '22001': // string_data_right_truncation
      return fail('VALIDATION', 'Alguno de los datos ingresados no es válido.')
  }

  // Detalle técnico solo en el log del servidor, nunca al cliente
  console.error(`[${context}]`, error.code, error.message, error.details ?? '')
  return fail('UNKNOWN', UNKNOWN_MESSAGE)
}
