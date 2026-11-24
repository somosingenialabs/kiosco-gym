# Prompt H: completar tablas nutricionales desde internet

Sos Senior Engineer con buen criterio de investigación. Vas a completar la información nutricional del catálogo del kiosco buscando en internet, sobre el trabajo que ya hizo una sesión anterior.

## Antes de empezar

1. Leé `03-contexto-sesiones.md` (misma carpeta) y respetá sus "Reglas de trabajo".
2. Leé `data/catalogo.csv` y `data/CATALOGO-REVISION.md` del repositorio: ahí está lo que ya se identificó, con fuentes, confianza y notas. No repitas búsquedas que las notas dicen que ya fallaron, salvo con un enfoque nuevo.

## Estado de partida

- 32 productos. Tabla completa solo en 9 (Monster, 5 Low Carb de Gentech, 3 aguas). 16 productos sin identificar.
- 16 fotos ya descargadas en `data/fotos/`.

## Herramientas y red

- **WebSearch y WebFetch:** para buscar y leer páginas. Si WebFetch rechaza un sitio, probá otra fuente.
- **Shell (curl o fetch de Node):** solo llega a estos dominios: `images.openfoodfacts.org`, `cdn.farmacialeloir.com.ar`, `farmacityar.vtexassets.com`, `http2.mlstatic.com`, `www.gentech.com.ar`. Úsala para bajar imágenes a `/tmp`. No insistas con otros dominios.
- **Leer rótulos en imágenes:** muchas fichas de producto incluyen, entre sus fotos, la del rótulo con la tabla nutricional. Conseguí las URL de todas las imágenes de la ficha (con WebFetch de la página del producto), bajá las candidatas desde los dominios permitidos y abrilas con la herramienta Read, que muestra imágenes. Es la fuente más confiable después del sitio de la marca. Para Farmacity, las imágenes de una ficha suelen estar en `farmacityar.vtexassets.com/arquivos/ids/<número>`; probá también números cercanos al de la foto principal.
- **Gentech Low Carb:** la caja exhibidora de cada sabor (fotos en `data/fotos/low-carb-*.webp` y en `www.gentech.com.ar/web/image/product.product/1956` a `1960/image_1024`) muestra los macros por sabor. Si se leen con claridad, usá esos valores por sabor en lugar de la tabla única de la línea, y anotá la fuente.

## Qué completar, por producto

- Porción (con su unidad), kcal, proteína, carbohidratos y grasas en gramos, tal como figuran en el rótulo por porción.
- Si el rótulo solo da valores por 100 g o 100 ml y la porción es conocida, calculá por porción y anotalo como "calculado de valores por 100".
- Suplementos en cápsulas o comprimidos: si el rótulo no informa energía ni macros, dejalos vacíos y poné en la descripción el contenido por porción que vende (por ejemplo "400 mg de magnesio por comprimido").
- Ceros solo si el rótulo dice cero o "no aporta cantidades significativas". Nunca completes un cero por suposición.
- `fuente_nutricion`: la URL concreta de donde sale el dato, indicando si es el sitio de la marca, una imagen del rótulo o un comercio.

## Productos sin identificar

Volvé a buscar con enfoques nuevos (nombre más "Argentina", "farmacia", "dietética", "suplemento"; variantes de escritura). Adoptá un candidato solo si se vende en Argentina y es claramente el más común con ese nombre; marcalo como supuesto, confianza baja, y anotá las alternativas. Si no hay candidato claro, dejalo vacío. **No inventes ningún dato.**

## Fotos (secundario)

Si al investigar encontrás una foto clara del frente para un producto que no tiene foto, en uno de los dominios permitidos, cargá su URL en `imagen_url` y corré `npm run fotos:descargar`: el script ya las normaliza al formato parejo del resto. No reemplaces fotos existentes.

## Archivos a actualizar

- `data/catalogo.csv`: mismo formato (separador `;`, UTF-8 con BOM, decimales con coma, mismas columnas y orden). No toques `precio_venta`, `costo` ni `stock_inicial`.
- `data/CATALOGO-REVISION.md`: actualizá la tabla con el nuevo estado y la confianza.

## Fuera de alcance

Código de la app, esquema de base, modo demostración.

## Verificación

`npm run seed:products` en modo simulación: tiene que leer y validar las 32 filas sin errores de formato.

## Informe final

Hasta 25 líneas: cuántos productos con tabla completa antes y después; cuántos nuevos identificados; qué fuentes usaste (marca, rótulo en imagen, comercio); fotos nuevas; y la lista de los que siguen sin datos y por qué.
