# Prompt E: rediseño según la marca One Wellness Club

Sos Senior Frontend Engineer con criterio de diseño. Vas a cambiar la identidad visual de la app para que siga la marca One Wellness Club. Es un cambio de piel: no cambia funcionalidad, flujos, textos funcionales ni estructura de datos.

## Antes de empezar

Leé completos, en la misma carpeta que este prompt:
1. `03-contexto-sesiones.md`: reglas de trabajo y mapa del repositorio. Ignorá la sección de venta al personal.
2. `06-marca-one-wellness.md`: la ficha de marca. Es tu especificación de diseño. Sus valores son aproximados; respetá el carácter aunque ajustes un tono por contraste.

## Archivos a leer

- `src/app/globals.css`: todos los tokens viven en `@theme`. Es el archivo principal del cambio.
- `src/app/layout.tsx`: importación de fuentes.
- `package.json`: paquetes de fuentes actuales.
- `src/components/ui/Button.tsx`, `Badge.tsx`, `Field.tsx`, `Dialog.tsx`, `Notice.tsx`, `Numpad.tsx`, `ProductImage.tsx`.
- `src/components/kiosk/ProductCard.tsx`, `NutritionBadges.tsx`, `CategoryTabs.tsx`, `KioskHeader.tsx`, `OpenCashScreen.tsx`, `CashReceipt.tsx`.
- `src/components/admin/AdminNav.tsx`, `AdminShell.tsx`.
- `src/app/login/page.tsx`.

Para el resto de los componentes no abras los archivos: buscá con grep los usos de los tokens o clases que cambies.

## Estrategia (en este orden)

1. **Tokens primero.** Cambiá los valores en `@theme` de `globals.css`. La app usa clases derivadas de los tokens (`bg-ink`, `bg-panel`, `text-fg`, `text-muted`, `bg-volt`, `text-volt-ink`, `text-flame`, `text-danger`, `font-display`, `rounded-card`, `rounded-ctl`), así que la mayor parte del rediseño sale de ahí.
2. **No renombres tokens.** `volt` pasa a ser el blanco de marca y `volt-ink` el negro sobre blanco, aunque el nombre quede histórico. Renombrar obligaría a tocar decenas de archivos. Dejá un comentario en `globals.css` que lo explique.
3. **Fuentes.** Reemplazá Barlow Condensed e Inter por Playfair Display (títulos y precios) y Montserrat (texto y controles), instaladas con paquetes `@fontsource` (verificá en npm el nombre exacto y si existe versión variable). Desinstalá los paquetes que dejen de usarse. Sin fuentes remotas.
4. **Ajustes puntuales** solo donde los tokens no alcancen, en los componentes listados arriba.
5. Hay unos pocos colores hexadecimales escritos directo en componentes (cinco coincidencias): buscá con grep y llevá a tokens los que correspondan.

## Qué debe cambiar

- Paleta monocromática de la ficha. El acento verde desaparece: acción principal en blanco papel con texto negro.
- Colores funcionales apagados: aviso en ámbar sobrio, error en rojo sobrio, éxito sin verde eléctrico. Solo para estados.
- Títulos, precios y montos en la serif, sin itálica. La serif en mayúsculas para títulos de pantalla; los precios, en caja normal y con cifras bien legibles.
- Rótulos de sección, etiquetas, pestañas y botones en la sans, mayúsculas chicas con interletrado amplio.
- Botones y pestañas en píldora. Tarjetas con borde fino en gris grafito y radio moderado.
- Badges nutricionales monocromáticos: la proteína se destaca por inversión (fondo claro, texto negro) y los demás van en contorno.
- Monograma "O" como marca de agua, hecho con texto en la serif (no una imagen), en login, abrir caja, comprobante y estados vacíos.
- Firma de texto "ONE" (serif) más "WELLNESS CLUB" (sans, interletrado amplio, con filete fino) en login, encabezado del kiosco, navegación de admin y comprobante. No dibujes un isotipo ni imites un logo.
- Textura de grano muy sutil en el fondo, hecha con CSS (sin archivos de imagen remotos). Si compromete legibilidad o rendimiento, omitila.
- Placeholder de producto sin foto en clave monocromática.
- Título de la pestaña y metadatos: "One Wellness Club · Kiosco".
- La banda del modo demostración puede conservar un color de aviso visible: no es parte de la marca y debe distinguirse.

## Qué no debe cambiar

- Funcionalidad, rutas, textos de botones y mensajes, estructura de componentes y lógica.
- Tamaño táctil mínimo de 44 px, foco visible, `prefers-reduced-motion` y los estilos de impresión del comprobante (verificá que siga saliendo en una hoja, en blanco con tinta negra).
- Nada en `supabase/`, `src/actions/`, `src/types/`, `src/lib/` (salvo que un color esté escrito ahí) ni `src/proxy.ts`.

## Legibilidad

El kiosco se usa de pie, con apuro y a distancia. La estética sobria no puede bajar la legibilidad:
- Contraste AA como mínimo en textos y controles. El texto secundario gris sobre negro es el punto de riesgo: comprobalo calculando el contraste de cada par de tokens y ajustá el tono si no llega.
- Precio y total siguen siendo lo más grande de la pantalla. La serif de alto contraste pierde trazos finos en tamaños chicos: no la uses por debajo de 18 px.
- Los estados "Sin stock", "Últimas N", la selección de medio de pago y el modo "Venta al personal" (si ya existe en el repositorio) deben seguir distinguiéndose con claridad sin depender del color: usá inversión, contorno, peso o ícono.

## Verificación final

`npx tsc --noEmit`, `npm run lint`, `npm run build`, `npm run test:units` y `npm run test:ui`. Informá el contraste calculado de los pares principales de tokens. Si podés levantar `npm run demo` con un navegador headless (el repositorio trae `playwright-core` y `scripts/dev/visual-check.ts` como referencia), sacá capturas de kiosco, checkout, abrir caja, inventario y login en tablet horizontal y celular, y revisalas. Si no, declaralo como no probado.

## Informe final

Según las reglas del contexto. Incluí la tabla de tokens antes y después.
