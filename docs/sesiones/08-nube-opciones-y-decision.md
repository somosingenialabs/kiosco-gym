# Publicación en la nube: opciones y decisión

Resumen de la investigación del 16/11/2026. Los precios se tomaron ese día de las páginas oficiales de cada servicio, en USD o EUR y sin impuestos. Cambian seguido: conviene volver a mirarlos antes de contratar.

## Decisión

**Vercel Pro para la app y Supabase Pro para la base, las dos en São Paulo. Unos USD 45 por mes más impuestos.**

| Servicio | Plan | Costo mensual | Qué incluye |
|---|---|---|---|
| Vercel | Pro, 1 asiento | USD 20 | USD 20 de consumo incluido; funciones fijables en la región `gru1` |
| Supabase | Pro | USD 25 | USD 10 de crédito de cómputo (alcanza para una instancia Micro), región `sa-east-1`, backups diarios guardados 7 días, sin pausa por inactividad |

Motivos: se despliega sin mantener servidores, Vercel es quien desarrolla Next.js, y Supabase Pro es lo que protege las ventas, la caja y el stock.

Cuidados al contratar:
- **Vercel:** el excedente de consumo no tiene tope por defecto. Hay que activar el control de gasto (Spend Management).
- **Supabase:** el tope de gasto viene activado por defecto; dejarlo así. Las fotos de producto no entran en los backups en ningún plan: hay que exportarlas aparte.
- **Vercel Hobby (gratis):** sus términos lo limitan a uso personal o no comercial. No corresponde para la caja de un negocio.

## Alternativas evaluadas

| Configuración | Costo mensual | Cuándo conviene | Riesgo principal |
|---|---|---|---|
| Cloudflare Workers Paid + Supabase Pro | USD 30 | Para bajar el costo sin arriesgar los datos | El soporte de `proxy.ts` en OpenNext para Cloudflare figura como experimental |
| Cloudflare Workers Paid + Supabase Free | USD 5 | Solo para una etapa de prueba | Supabase Free no hace backups y pausa el proyecto tras una semana sin uso |
| VPS Hetzner + Coolify + Supabase autoalojado | 31 a 36 EUR | Solo con experiencia en servidores Linux | Seguridad, actualizaciones y backups a cargo propio; sin región en Sudamérica |

Otros servicios de hosting: Netlify (USD 9 a 20; elegir São Paulo exige el plan Pro), Railway (desde USD 5; sin región en Sudamérica), Render (USD 7; el plan gratis duerme a los 15 minutos), Fly.io (unos USD 4; tiene São Paulo pero requiere Docker y línea de comandos).

## Supabase Free contra Pro

| | Free | Pro |
|---|---|---|
| Precio | USD 0 | USD 25 por mes |
| Tamaño de base | 500 MB | 8 GB |
| Archivos (Storage) | 1 GB | 100 GB |
| Tráfico de salida | 5 GB | 250 GB |
| Pausa por inactividad | Sí, tras una semana | Nunca |
| Backups | Ninguno | Diarios, 7 días |
| Recuperación a un momento puntual | No | Opcional, unos USD 100 por mes |

La capacidad de Free sobra para este uso (200 fotos de 150 KB son unos 30 MB). Lo que lo descarta es la falta de backups y la pausa.

## Celulares

- La app ya es web y responsive: publicada sobre HTTPS se usa desde cualquier teléfono.
- Hacerla instalable (PWA) agrega ícono en la pantalla de inicio y pantalla completa. En Android se instala desde Chrome. En iPhone se instala a mano, desde Compartir y "Agregar a pantalla de inicio".
- No hace falta app nativa. Publicar en tiendas cuesta USD 99 por año en Apple y USD 25 por única vez en Google Play.

## Dominio y pago desde Argentina

- **Dominio:** no se pudo verificar el precio vigente del .com ni el arancel actual de NIC Argentina para .com.ar. Sin dominio propio, Vercel entrega una dirección `*.vercel.app` con HTTPS.
- **Percepción del 30%:** según notas periodísticas de septiembre y noviembre de 2026 (no una fuente oficial de ARCA), sigue vigente sobre consumos con tarjeta en dólares y se evita pagando el resumen con dólares propios.
- **IVA sobre servicios digitales:** no se pudo verificar.

## Fuentes

- [Supabase Pricing](https://supabase.com/pricing)
- [Supabase: Database Backups](https://supabase.com/docs/guides/platform/backups)
- [Supabase: Regions](https://supabase.com/docs/guides/platform/regions)
- [Vercel Pricing](https://vercel.com/pricing)
- [Vercel Terms of Service](https://vercel.com/legal/terms)
- [Vercel Regions](https://vercel.com/docs/regions)
- [Cloudflare Workers Pricing](https://developers.cloudflare.com/workers/platform/pricing/)
- [OpenNext: Cloudflare known issues](https://opennext.js.org/cloudflare/known-issues)
- [Netlify Pricing](https://www.netlify.com/pricing/)
- [Railway Pricing](https://railway.com/pricing)
- [Render Pricing](https://render.com/pricing)
- [Fly.io Pricing](https://docs.fly.io/about/pricing)
- [Hetzner Cloud](https://www.hetzner.com/cloud/)
- [Next.js: PWA guide](https://nextjs.org/docs/app/guides/progressive-web-apps)
