# Prompt G: catálogo real de productos

Sos Senior Full-Stack Engineer con buen criterio de investigación. Vas a armar el catálogo real del kiosco: identificar cada producto, conseguir su tabla nutricional oficial y una imagen oficial, y dejar listos los scripts para cargarlo. No hay proyecto Supabase real todavía: no cargues nada en ninguna base.

## Antes de empezar

Leé completo `03-contexto-sesiones.md` (misma carpeta). Respetá sus "Reglas de trabajo". El repositorio ya tiene la venta al personal, la marca One Wellness, la PWA y la guía de despliegue.

## Lista del cliente (textual)

- **Bebidas:** Monster, Baly, Amino energy, Suerox, Agua 500, Agua 700, Agua 1,5, Gatorade.
- **Snacks:** Alfajor Sigma, Protein bar strawberry, Protein bar banana split, Protein bar peanut butter, Low carb pistacho, Low carb peanut butter crunch, Low carb cookie crunch, Low carb brownie crunch, Low carb raspberry crunch.
- **Suplementos:** Proteína Star, Creatina Star, Magnesio sport, Magnesio 400, One, B-50, Vitamina E, Multi colágeno, Lax, Omega 3, Cartílago de tiburón, Lactobacillus, Agial, Valeriana, Glutamina.

Son 32 productos. Es un gimnasio en Mar del Plata, Argentina.

## Parte 1: investigación (WebSearch y WebFetch)

Para cada producto:

1. **Identificación.** El producto más probable que se vende en Argentina con ese nombre: marca, variante o sabor, y tamaño. Pistas: los nombres en inglés de las barras sugieren una misma línea de producto para "Protein bar" y otra para "Low carb ... crunch"; buscá qué marca vende esos sabores exactos en Argentina. "Proteína Star" y "Creatina Star" son probablemente de Star Nutrition. Si hay varias variantes igual de probables, elegí la más común y anotá las alternativas.
2. **Tabla nutricional por porción** de una fuente oficial (sitio de la marca, rótulo publicado, tienda oficial). Si no hay oficial, un comercio grande que muestre la foto del rótulo. Datos: porción, kcal, proteína, carbohidratos y grasas en gramos.
   - Para cápsulas y comprimidos sin aporte calórico relevante, dejá kcal y macros vacíos y anotá en la descripción el dato que vende (por ejemplo, miligramos de magnesio por porción).
   - Para el agua, cero en todo, solo si es agua sin sabor ni azúcar.
3. **Descripción** de una línea, en español, escrita con tus palabras y orientada a vender (qué es y para qué sirve). No copies textos de marketing ni afirmaciones de salud que el envase no haga.
4. **Imagen oficial:** URL directa de una foto del envase, preferentemente fondo blanco, desde el sitio de la marca, su tienda oficial o un distribuidor oficial. Anotá también la página donde la encontraste.
5. **Confianza** (alta, media o baja) y qué supusiste.

Nunca inventes un dato. Si no lo encontrás, dejalo vacío y explicalo en notas.

## Parte 2: archivos

### `data/catalogo.csv`

Para abrir con Excel en Argentina: separador `;`, codificación UTF-8 con BOM, decimales con coma. Una fila por producto, columnas en este orden:

`slug; nombre; categoria; descripcion; porcion; kcal; proteina_g; carbohidratos_g; grasas_g; precio_venta; costo; stock_inicial; marca_variante; confianza; fuente_nutricion; imagen_url; imagen_pagina; notas`

- `nombre`: corto y claro para el kiosco, incluyendo sabor y tamaño cuando corresponda (por ejemplo "Monster Energy Original 473 ml").
- `categoria`: `drinks`, `bars` (todos los snacks, alfajor incluido) o `supplements`.
- `precio_venta`, `costo` y `stock_inicial`: **vacíos**. Los completa el cliente.

### `data/CATALOGO-REVISION.md`

Tabla para que el cliente revise rápido: producto de la lista, lo que identificaste, confianza y qué tiene que mirar. Primero los de confianza media o baja. Al final, las instrucciones para completar precio, costo y stock en el CSV con Excel y guardarlo sin cambiar el formato.

### `scripts/download-images.ts` y `npm run fotos:descargar`

- Lee `imagen_url` del CSV y descarga cada foto a `data/fotos/<slug>.webp`, reducida a 800 px como máximo de lado.
- Para convertir, usá `sharp` si ya está en `node_modules` (Next lo suele traer); si no está, guardá el original y avisá. No agregues dependencias nuevas.
- Saltea las que ya existen, informa las que fallan y sigue con el resto.
- Tiene que funcionar en Windows desde PowerShell (`npm.cmd run fotos:descargar`), porque el cliente puede correrlo en su PC.

### `scripts/seed-products.ts` y `npm run seed:products`

- Lee el CSV y las fotos de `data/fotos/`.
- Valida cada fila con los esquemas Zod existentes (`productInputSchema`, incluido `costPrice`).
- Filas sin `precio_venta`: no las carga; las lista al final.
- Por defecto es una simulación que muestra qué haría. Solo escribe si se pasa `--confirmar`.
- Se autentica como un usuario **admin** con email y contraseña pedidos por consola al ejecutar (no se guardan en archivos), porque las funciones SQL validan el rol. No uses la clave secreta para saltear esa validación.
- Crea cada producto con la función `create_product` (stock inicial incluido), sube la foto al bucket con los helpers de `src/lib/storage.ts` y actualiza `image_url`.
- Si ya existe un producto con el mismo nombre, no lo duplica: lo informa y lo saltea.
- Lee la URL y la clave publicable de `.env.local`.

### Etiqueta de categoría

En `src/lib/format.ts`, la categoría `bars` pasa a mostrarse como "Snacks" (la lista del cliente usa ese nombre). Solo la etiqueta; el valor interno no cambia. Buscá con grep otros textos visibles que digan "Barras" y ajustalos.

### README

Sección corta "Catálogo de productos": cómo completar el CSV, descargar fotos y cargar.

## Descarga de fotos en este entorno

Al terminar la Parte 1, intentá `npm run fotos:descargar` acá. La red de este entorno suele bloquear sitios que no son registros de paquetes: si falla con 403, no insistas ni busques rodeos. Anotá la lista de dominios distintos de las `imagen_url` para que el cliente los habilite.

## Fuera de alcance

Cargar datos en una base real. Cambiar el esquema de base. Cambiar el modo demostración (se actualiza cuando haya precios reales).

## Verificación final

`npx tsc --noEmit`, `npm run lint`, `npm run test:units`, `npm run test:ui`. Corré `npm run seed:products` en modo simulación contra el CSV para comprobar que lo lee y valida, con un precio de prueba en una copia temporal fuera de `data/` (el CSV entregado queda con precios vacíos). Probá el script de descarga con lo que permita la red.

## Informe final

Hasta 30 líneas: archivos creados o modificados; cuántos productos con confianza alta, media y baja; cuántos con tabla nutricional completa y cuántas imágenes encontradas; si la descarga funcionó acá; la lista de dominios de las imágenes; y qué no pudiste verificar.
