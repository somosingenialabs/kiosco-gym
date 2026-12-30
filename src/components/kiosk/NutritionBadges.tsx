import { cn } from '@/lib/cn'
import { formatInt, formatNumber } from '@/lib/format'

type Props = {
  calories: number | null
  protein: number | null
  carbs: number | null
  fats: number | null
  servingSize: string | null
  compact?: boolean
}

/**
 * La proteína es el dato de mayor jerarquía. Los valores null no muestran badge;
 * si los cuatro son null, no se renderiza nada (sin hueco en la tarjeta).
 */
export function NutritionBadges({ calories, protein, carbs, fats, servingSize, compact }: Props) {
  if (calories === null && protein === null && carbs === null && fats === null) return null
  const minor = [
    calories !== null ? { k: 'kcal', v: formatInt(calories), label: 'kcal' } : null,
    carbs !== null ? { k: 'carbs', v: `${formatNumber(carbs)} g`, label: 'carbohidratos' } : null,
    fats !== null ? { k: 'fats', v: `${formatNumber(fats)} g`, label: 'grasas' } : null,
  ].filter((x): x is { k: string; v: string; label: string } => x !== null)

  return (
    <div className="flex flex-col gap-1.5">
      <ul className="flex flex-wrap items-center gap-1.5" aria-label="Valores nutricionales">
        {protein !== null ? (
          <li
            className={cn(
              'flex items-baseline gap-1 rounded-lg bg-volt font-display font-bold leading-none text-volt-ink',
              compact ? 'px-2 py-1 text-[max(1.125rem,18px)]' : 'px-2.5 py-1.5 text-2xl',
            )}
          >
            <span>{formatNumber(protein)} g</span>
            <span className="text-[0.62em] font-bold uppercase tracking-wider">proteína</span>
          </li>
        ) : null}
        {minor.map((m) => (
          <li
            key={m.k}
            className="rounded-lg border border-line px-2 py-1 text-xs font-semibold leading-none text-fg"
            title={m.label}
          >
            {m.k === 'kcal' ? (
              <>
                {m.v} <span className="text-muted">kcal</span>
              </>
            ) : (
              <>
                <span className="text-muted">{m.k === 'carbs' ? 'HC' : 'Gr'}</span> {m.v}
              </>
            )}
          </li>
        ))}
      </ul>
      {servingSize ? <p className="text-xs text-muted">por porción · {servingSize}</p> : null}
    </div>
  )
}
