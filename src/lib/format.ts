import type { Category, PaymentMethod, StockReason } from '@/types/domain'

export const TIME_ZONE = 'America/Argentina/Buenos_Aires'

export const CATEGORY_LABELS: Record<Category, string> = {
  bars: 'Snacks',
  drinks: 'Bebidas',
  supplements: 'Suplementos',
  other: 'Otros',
}

export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  cash: 'Efectivo',
  qr: 'QR',
  transfer: 'Transferencia',
  card: 'Tarjeta',
}

export const REASON_LABELS: Record<StockReason, string> = {
  initial: 'Stock inicial',
  sale: 'Venta',
  restock: 'Reposición',
  adjustment: 'Ajuste',
  loss: 'Pérdida o vencimiento',
}

const ars = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})
const arsExact = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})
const num = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1 })
const int = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 })

/** Pesos argentinos: sin decimales si el monto es entero ($ 1.500), con 2 si no ($ 1.500,50). */
export function formatCurrency(value: number): string {
  const rounded = Math.round(value * 100) / 100
  return (Number.isInteger(rounded) ? ars : arsExact).format(rounded)
}

/** Siempre con 2 decimales (comprobantes y diferencias). */
export function formatCurrencyExact(value: number): string {
  return arsExact.format(Math.round(value * 100) / 100)
}

/** Con signo explícito: +$ 100 / -$ 100. */
export function formatSignedCurrency(value: number): string {
  if (value === 0) return formatCurrency(0)
  return `${value > 0 ? '+' : '−'}${formatCurrency(Math.abs(value))}`
}

export function formatNumber(value: number): string {
  return num.format(value)
}

export function formatInt(value: number): string {
  return int.format(value)
}

export function formatSignedInt(value: number): string {
  if (value === 0) return '0'
  return `${value > 0 ? '+' : '−'}${int.format(Math.abs(value))}`
}

const dateTime = new Intl.DateTimeFormat('es-AR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
  timeZone: TIME_ZONE,
})
const timeOnly = new Intl.DateTimeFormat('es-AR', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
  timeZone: TIME_ZONE,
})

export function formatDateTime(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '—' : dateTime.format(d)
}

export function formatTime(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '—' : timeOnly.format(d)
}

/**
 * Convierte lo que tipea una persona ("1.500", "12,5", "12.5") en número.
 * Vacío -> null. Texto inválido -> NaN.
 */
export function parseDecimalInput(raw: string): number | null {
  const s = raw.trim().replace(/\s+/g, '').replace(/^\$/, '')
  if (s === '') return null
  let normalized: string
  if (s.includes(',')) normalized = s.replace(/\./g, '').replace(',', '.')
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) normalized = s.replace(/\./g, '')
  else normalized = s
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) return Number.NaN
  return Number(normalized)
}

/** Entero estricto desde texto ("12" -> 12). Vacío -> null, inválido -> NaN. */
export function parseIntegerInput(raw: string): number | null {
  const s = raw.trim()
  if (s === '') return null
  return /^-?\d+$/.test(s) ? Number(s) : Number.NaN
}
