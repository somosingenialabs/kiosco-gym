/**
 * Rangos de fecha para los filtros. El negocio opera en Argentina (UTC-3 todo el año, sin horario de verano),
 * así que "un día" va de 00:00:00 a 23:59:59.999 con offset -03:00. Los extremos son inclusivos.
 */
const OFFSET = '-03:00'
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

export function isDateOnly(value: string | undefined | null): value is string {
  if (!value || !DATE_RE.test(value)) return false
  const d = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(value)
}

export function startOfDayIso(date: string): string {
  return `${date}T00:00:00.000${OFFSET}`
}

export function endOfDayIso(date: string): string {
  return `${date}T23:59:59.999${OFFSET}`
}

/** De los parámetros de URL (YYYY-MM-DD) al rango ISO que esperan las actions. Ignora valores inválidos. */
export function toIsoRange(from?: string | null, to?: string | null): { from?: string; to?: string } {
  const out: { from?: string; to?: string } = {}
  if (isDateOnly(from)) out.from = startOfDayIso(from)
  if (isDateOnly(to)) out.to = endOfDayIso(to)
  return out
}
