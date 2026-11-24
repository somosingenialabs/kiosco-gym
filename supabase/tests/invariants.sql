-- Verificación 8: para cada producto, stock_quantity = suma de sus deltas.
-- Debe devolver CERO filas.
select p.id, p.name, p.stock_quantity, coalesce(sum(m.delta), 0) as sum_deltas
from public.products p
left join public.stock_movements m on m.product_id = p.id
group by p.id, p.name, p.stock_quantity
having p.stock_quantity <> coalesce(sum(m.delta), 0);

-- Complemento: el resulting_stock del último movimiento coincide con el stock actual.
select p.id, p.stock_quantity, last_m.resulting_stock
from public.products p
join lateral (
  select resulting_stock from public.stock_movements m
  where m.product_id = p.id order by created_at desc, id desc limit 1
) last_m on true
where last_m.resulting_stock <> p.stock_quantity;
