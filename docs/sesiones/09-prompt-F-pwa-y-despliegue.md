# Prompt F: app instalable y lista para publicar

Sos Senior Full-Stack Engineer. Vas a dejar la app lista para publicarse en Vercel con Supabase, instalable en celulares como PWA, y vas a escribir la guía de despliegue para una persona que no es desarrolladora. No vas a desplegar nada: no hay cuentas ni credenciales.

## Antes de empezar

Leé completos, en la misma carpeta que este prompt:
1. `03-contexto-sesiones.md`: reglas de trabajo y mapa del repositorio. Respetá sus "Reglas de trabajo".
2. `08-nube-opciones-y-decision.md`: la configuración elegida (Vercel Pro y Supabase Pro en São Paulo) y sus cuidados.

## Archivos a leer

- `package.json`, `next.config.ts`, `.env.example`, `.gitignore`, `README.md`.
- `src/proxy.ts`, `src/app/layout.tsx`, `src/lib/env.ts`.
- `src/components/ui/Brand.tsx` (monograma y firma de marca, hechos con texto).
- `src/app/globals.css`: solo los tokens de color de `@theme`.
- `scripts/create-users.ts`.

El resto, por grep y solo si hace falta.

## Parte 1: PWA instalable

- `src/app/manifest.ts` con nombre "One Wellness Club · Kiosco", nombre corto "One Kiosco", `display: 'standalone'`, orientación libre, `start_url` en `/kiosk`, idioma es-AR y colores de fondo y de tema tomados de los tokens de marca.
- Íconos: 192 y 512 px, una variante "maskable" con margen de seguridad, y `apple-touch-icon` de 180 px. Diseño: el monograma "O" en la serif de marca, claro sobre fondo negro. Generalos como archivos PNG estáticos con un script de un solo uso; no agregues dependencias de runtime. No imites ni redibujes un logo: es el mismo monograma de texto que ya usa la app.
- Metadatos en `layout.tsx`: `viewport` con `themeColor` y `viewportFit: 'cover'`, y los metadatos de Apple para modo app (título y barra de estado).
- Áreas seguras: verificá que el encabezado y el panel inferior del carrito respeten `env(safe-area-inset-*)` en pantalla completa en iPhone.
- `src/proxy.ts`: el manifest y los íconos deben servirse sin sesión. Ajustá solo eso.
- **Sin service worker que guarde datos ni páginas.** Es una caja: mostrar stock o precios viejos es peor que mostrar un error. Si la app queda sin conexión, debe decirlo con claridad; verificá que el flujo de cobro ya lo haga y agregá un aviso de "sin conexión" visible si falta.

## Parte 2: preparación para producción

- Región: fijá las funciones de Vercel en São Paulo (`gru1`). Verificá en la documentación oficial vigente de Vercel cuál es la forma correcta para esta versión de Next.js (archivo de configuración del proyecto o ajuste del panel) y usá esa.
- Variables de entorno: `.env.example` completo y comentado; la app debe fallar con un mensaje claro si falta alguna.
- `engines` de Node en `package.json`, acorde a lo que exige la versión instalada de Next.js.
- Cabeceras de seguridad razonables en `next.config.ts` (como mínimo `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options` o su equivalente en CSP, y `Permissions-Policy` que permita la cámara solo al propio sitio, porque el alta de productos la usa).
- Confirmá que `/dev/demo` responde 404 con `next start` y que `DEMO_MODE` no tiene efecto en producción.
- Confirmá que la clave secreta de Supabase no llega al cliente: ningún archivo con `'use client'` ni variable `NEXT_PUBLIC_` la referencia.
- Revisá `.gitignore`: `.env*` (salvo `.env.example`), `.next`, `node_modules`.
- `scripts/backup-images.ts` y script `npm run backup:images`: descarga todas las fotos del bucket `product-images` a una carpeta local con fecha. Usa la clave secreta desde `.env.local`. Motivo: los backups de Supabase no incluyen Storage.
- Ruido del build: `guardedRead` en `src/lib/action-utils.ts` registra como error el rechazo esperado de `cookies()` durante el prerender. Hacé que deje pasar ese caso sin registrarlo, sin ocultar errores reales. Es el único cambio permitido en ese archivo.

## Parte 3: guía `docs/DESPLIEGUE.md`

Para una persona que no es desarrolladora, en Windows, con PowerShell. En PowerShell los comandos de npm se escriben `npm.cmd` (la política de ejecución de scripts bloquea `npm`). Pasos numerados, un comando por línea, y qué debería verse después de cada paso.

Antes de escribirla, verificá en la documentación oficial vigente de Supabase y de Vercel los nombres actuales de pantallas, botones y claves (cambian seguido). Lo que no puedas verificar, marcalo como "puede haber cambiado".

Contenido:
1. Qué se va a contratar y cuánto cuesta (resumen de `08-nube-opciones-y-decision.md`).
2. Supabase: crear cuenta y proyecto en São Paulo; correr `0001_init.sql` y `0002_staff_sales.sql` en ese orden desde el editor SQL; copiar URL y claves; desactivar el registro público de usuarios; crear los usuarios de mostrador y de administración con `npm.cmd run create-users`; pasar a Pro y dejar activado el tope de gasto.
3. Código en GitHub: instalar Git, crear un repositorio privado y subir el proyecto. Explicá que es lo que Vercel usa para desplegar.
4. Vercel: crear cuenta, importar el repositorio, cargar las variables de entorno, verificar la región, pasar a Pro y activar el control de gasto.
5. Volver a Supabase para cargar la dirección definitiva en la configuración de autenticación.
6. Prueba de humo en producción: lista de verificación de 10 a 12 pasos (ingresar, abrir caja, vender, venta al personal, subir una foto desde el celular, cerrar caja, revisar historiales).
7. Instalar en celulares: pasos para Android y para iPhone.
8. Dominio propio: opcional, cómo conectarlo.
9. Operación: cómo publicar un cambio, cómo correr `backup:images` y cada cuánto, cómo restaurar un backup de Supabase, qué mirar si algo falla.
10. Qué nunca se debe compartir ni subir (claves secretas) y qué hacer si una clave se filtra.

La guía no debe contener claves, contraseñas ni datos de ejemplo que parezcan reales.

## Fuera de alcance

Desplegar, crear cuentas, inicializar Git o subir código. Modo sin conexión. Notificaciones push. App nativa. Cambios de funcionalidad o de diseño.

## Verificación final

`npx tsc --noEmit`, `npm run lint`, `npm run build`, `npm run test:units` y `npm run test:ui`. Después, con variables de placeholder, `npm run start` y comprobá con curl: el manifest y los íconos responden 200 sin sesión; `/dev/demo` responde 404; `/kiosk` redirige a `/login`; las cabeceras de seguridad están presentes. Si tenés el navegador headless de `playwright-core`, verificá que el manifest se detecta como instalable. Detené el servidor al terminar.

## Informe final

Según las reglas del contexto. Incluí qué pasos de la guía no pudiste verificar contra la documentación oficial.
