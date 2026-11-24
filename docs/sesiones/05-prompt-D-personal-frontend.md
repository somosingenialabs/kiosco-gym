# Prompt D: venta al personal, frontend

Sos Senior Frontend Engineer. Vas a agregar a la UI la venta al personal a cuenta, a precio de costo. El backend de esta función ya está implementado en el repositorio (migración 0002, tipos, validación y actions).

## Antes de empezar

Leé completo `03-contexto-sesiones.md` (está en la misma carpeta que este prompt). Su sección "Ampliación del contrato: venta al personal a cuenta" es tu especificación funcional. Respetá sus "Reglas de trabajo".

## Archivos a leer

- `src/types/domain.ts`, `src/actions/staff.ts`, `src/actions/sales.ts` (firmas).
- Kiosco: `src/components/kiosk/KioskApp.tsx`, `KioskHeader.tsx`, `ProductGrid.tsx`, `ProductCard.tsx`, `CartPanel.tsx`, `CheckoutDialog.tsx`, `CashBreakdown.tsx`, `CashReceipt.tsx`, `CloseCashScreen.tsx`, `actions.ts`.
- Lógica: `src/lib/cart-logic.ts`, `src/lib/sale-flow.ts`, `src/stores/cart.ts`, `src/lib/format.ts`, `src/lib/product-form.ts`.
- Admin: `src/components/admin/InventoryClient.tsx`, `ProductFormPanel.tsx`, `SalesTable.tsx`, `CashSessionsTable.tsx`, `AdminNav.tsx`, `FilterBar.tsx`, `actions.ts`; `src/app/admin/sales/page.tsx` y `src/app/admin/cash/page.tsx` como modelo de página.
- Demo: `src/components/dev/DemoHarness.tsx`, `demo-data.ts`.
- Pruebas: `scripts/check-ui.ts`.

No toques `supabase/`, `src/actions/`, `src/types/`, `src/proxy.ts` ni la lógica de `src/lib/validation.ts`. Si el backend no ofrece algo que necesitás, resolvelo en la UI y anotalo en observaciones.

## Kiosco

Modo de venta:
- Control visible en el encabezado o sobre el carrito para alternar entre "Venta" y "Venta al personal".
- Al pasar a personal se elige el empleado de la lista de activos (buscable, con botones grandes). Sin empleado elegido no se puede cobrar. El empleado se puede cambiar.
- El modo personal debe ser inconfundible: banda fija con "Venta al personal · <nombre> · precios de costo" y un tratamiento visual distinto del carrito. El riesgo a evitar es cobrarle a un cliente a precio de costo sin notarlo.
- En modo personal, tarjetas y carrito muestran el costo. Los productos sin costo quedan deshabilitados con la leyenda "Sin costo cargado".
- Si al cambiar de modo hay ítems sin costo en el carrito, avisá cuáles se quitan y pedí confirmación.
- El modo y el empleado no se persisten: una recarga vuelve a "Venta". Después de una venta al personal exitosa, el kiosco vuelve a "Venta".
- Los precios mostrados salen de los productos actuales según el modo; el total del servidor es el definitivo.

Checkout en modo personal:
- Sin selector de medio de pago ni cálculo de vuelto.
- Resumen con el empleado y el texto "Se anota a cuenta de <nombre>. No ingresa dinero a la caja."
- Llama a `registerSale` con `saleType: 'staff'` y `staffMemberId`. El manejo de `saleGroupId`, reintentos y doble toque es el mismo que hoy.
- Errores nuevos: `COST_NOT_SET` quita o marca la línea afectada y lo explica; `STAFF_NOT_FOUND` pide elegir otro empleado y conserva el carrito.

Caja:
- El resumen del cierre y el comprobante muestran una línea aparte: "Consumo del personal (a cuenta, no ingresa a caja)" con cantidad y total. No se suma al total vendido ni al efectivo esperado.

## Admin

Inventario:
- Campo "Costo" en alta y edición, opcional, con validación. Columna de costo en la tabla y margen calculado cuando hay costo.
- Indicador y filtro "Sin costo" para detectar productos que no pueden venderse al personal.
- La vista previa de la tarjeta sigue mostrando el precio de venta.

Personal (`/admin/staff`, nuevo, con `page`, `loading` y `error`):
- Tabla de empleados con nombre, estado, consumido, saldado y saldo. Saldo distinto de cero resaltado. Opción para ver inactivos.
- Alta, edición del nombre, y desactivar o reactivar con confirmación.
- Detalle por empleado: consumos (fecha, productos, total) y liquidaciones (fecha, monto, nota), con filtro por fechas.
- "Registrar liquidación": monto, nota opcional y vista previa del saldo resultante. Aclaración visible de que no mueve la caja. Si el monto supera el saldo, avisá y pedí confirmación.
- Sumá "Personal" a la navegación de Admin.

Ventas (`/admin/sales`):
- Distintivo de tipo (Venta o Personal), nombre del empleado cuando corresponde y "A cuenta" en lugar del medio de pago.
- Filtro por tipo. Los totales del listado separan ventas comunes de consumo del personal.

Cajas (`/admin/cash`):
- El detalle de cada caja muestra el consumo del personal aparte.

## Modo demostración

El usuario prueba la app con `npm run demo`, así que esta función debe poder recorrerse completa ahí:
- `demo-data.ts`: costos en la mayoría de los productos (dejá al menos uno sin costo), tres o cuatro empleados (uno inactivo) y algún consumo y liquidación de ejemplo.
- `DemoHarness.tsx`: versiones en memoria de las actions nuevas y de `registerSale` con ambos tipos, y acceso a la vista de Personal.
- Sumá las actions nuevas a `KioskActions` e `InventoryActions`, o creá un objeto equivalente para Personal con el mismo patrón.

## Pruebas

Sumá a `scripts/check-ui.ts`:
1. Total del carrito en modo personal calculado con costos.
2. Un producto sin costo no se puede agregar en modo personal; al cambiar de modo se detectan los ítems a quitar.
3. La llamada a `registerSale` en modo personal lleva `saleType: 'staff'` y `staffMemberId`, y no lleva `paymentMethod`.
4. Tras una venta al personal exitosa el modo vuelve a "Venta".
5. Margen y saldo resultante de una liquidación.
6. Las pruebas existentes siguen pasando.

## Verificación final

`npx tsc --noEmit`, `npm run lint`, `npm run build`, `npm run test:units` y `npm run test:ui`. Si podés levantar `npm run demo` y tenés un navegador headless (el repositorio trae `playwright-core` y `scripts/dev/visual-check.ts` como referencia), recorré en el demo una venta al personal completa y la pantalla de Personal. Si no, declaralo como no probado.

## Informe final

Según las reglas del contexto.
