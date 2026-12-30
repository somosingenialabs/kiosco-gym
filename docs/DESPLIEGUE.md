# Guía de despliegue: One Kiosco en internet

Para una persona que no es desarrolladora. Sistema: Windows, con PowerShell. Tiempo estimado: 2 a 3 horas la primera vez.

Convenciones:
- Los comandos van en PowerShell, **uno por línea**. En PowerShell se escribe `npm.cmd` (y no `npm`) porque la política de ejecución de scripts bloquea `npm`.
- Lo que está entre `<` y `>` lo reemplazás vos. No escribas los signos `<` `>`.
- **[puede haber cambiado]** marca nombres de pantallas o botones que no pudimos comprobar en la documentación oficial vigente al escribir esta guía (16/11/2026). Si la pantalla es distinta, buscá la opción equivalente.
- Los precios y límites de la sección 1 se revisaron el 14/12/2026.
- **La app ya está publicada para pruebas** en <https://kiosco-gym.netlify.app>, con esta misma configuración. Los pasos 2 a 5 sirven para entender cómo se armó o para publicar otra copia, por ejemplo para otro gimnasio.
- Esta guía no incluye claves ni contraseñas. Las tuyas se generan en cada servicio y **no se comparten con nadie**.

---

## 1. Qué se va a contratar y cuánto cuesta

| Servicio | Para qué | Plan | Costo mensual |
|---|---|---|---|
| Supabase | Base de datos, usuarios y fotos | Free, región Ohio (`us-east-2`) | USD 0 |
| Netlify | Publicar la app en internet | Free | USD 0 |
| GitHub | Guardar el código (Netlify lo toma de ahí) | Gratis, repositorio público | USD 0 |
| **Total** | | | **USD 0** |

- **Límites de Supabase Free:** 500 MB de base, 1 GB de fotos, **sin backups automáticos**, y el proyecto **se pausa tras una semana sin actividad**.
- **Límites de Netlify Free:** 300 créditos por mes. El consumo se ve en el panel del equipo.
- **Recomendado para uso real:** Supabase Pro (desde USD 25 por mes), que incluye backups diarios guardados 7 días. Netlify Pro cuesta USD 20 por mes y hoy no hace falta, salvo que el consumo supere el plan gratis.
- Los precios no incluyen impuestos y cambian seguido: miralos antes de contratar. El pago desde Argentina puede tener percepciones sobre consumos en dólares con tarjeta.
- **Por qué Ohio:** Netlify Free ejecuta el servidor ahí y cada acción de la app hace varias consultas seguidas a la base, así que conviene que estén juntos.
- Dominio propio: opcional, aparte (paso 8). Sin dominio, la app queda en una dirección `algo.netlify.app` con HTTPS.
- Tenés que tener a mano: un correo que revises y un celular. La tarjeta solo hace falta si pasás a un plan pago.

---

## 2. Supabase: base de datos y usuarios

### 2.1 Crear cuenta y proyecto
1. Entrá a <https://supabase.com> y creá una cuenta (**Sign up**). Confirmá el correo.
2. Creá una organización si te la pide (nombre: el del negocio).
3. Creá un proyecto nuevo (botón **New project** [puede haber cambiado]). Completá:
   - Nombre: `one-kiosco`.
   - Contraseña de la base de datos: generala con el botón del formulario y guardala en tu gestor de contraseñas. No se usa en esta guía, pero no se puede ver después.
   - Región: **East US (Ohio)** (código `us-east-2`), la misma donde Netlify Free ejecuta la app. Importante: no se puede cambiar después.
4. Esperá a que termine de crearse. **Debería verse** el panel del proyecto con el menú lateral.

### 2.2 Crear las tablas (tres archivos SQL, en este orden)
1. En el menú lateral abrí **SQL Editor**.
2. Abrí el archivo `supabase\migrations\0001_init.sql` del proyecto con el Bloc de notas, seleccioná todo (Ctrl+A), copiá (Ctrl+C).
3. En el SQL Editor abrí una consulta nueva ("New query" [puede haber cambiado]), pegá (Ctrl+V) y apretá **Run**.
   **Debería verse** un mensaje de éxito ("Success. No rows returned" o similar). Si aparece un error en rojo, no sigas: copiá el mensaje y consultalo antes de continuar.
4. Repetí con `supabase\migrations\0002_staff_sales.sql` (**siempre después** del 0001) y después con `supabase\migrations\0003_cash_staff.sql`, cada uno en una consulta nueva.
   **Debería verse** otra vez el mensaje de éxito.
5. Comprobación: en el menú lateral, **Table Editor** debería listar las tablas `products`, `cash_sessions`, `sale_groups`, `sales`, `stock_movements` y las de personal.

### 2.3 Copiar la dirección y las claves
1. Abrí **Settings** (engranaje del menú lateral) y luego **API Keys**. La dirección del proyecto (URL) también aparece en el diálogo **Connect**, en la parte superior del panel.
2. Anotá en un archivo de texto **privado** (no en la nube compartida, no por WhatsApp):
   - **Project URL**: algo como `https://<codigo>.supabase.co`.
   - **Publishable key**: empieza con `sb_publishable_`. Es pública.
   - **Secret key**: empieza con `sb_secret_`. Es **secreta**: da acceso total a los datos.
3. Si tu proyecto solo muestra claves "legacy" (`anon` y `service_role`, largas, que empiezan con `eyJ`), usá `anon` donde esta guía dice "publishable" y `service_role` donde dice "secret". Supabase las está retirando hacia fines de 2026.

### 2.4 Desactivar el registro público
Para que solo entren los usuarios que creás vos:
1. Abrí **Authentication** y buscá **Sign In / Providers** [puede haber cambiado el nombre del menú].
2. Apagá la opción **Allow new users to sign up** y guardá.
   **Debería verse** la opción apagada después de guardar y recargar.

### 2.5 Instalar lo necesario para correr comandos
1. Instalá Node.js versión 22 LTS desde <https://nodejs.org> (instalador por defecto; el proyecto pide Node 20.9 o superior).
2. Abrí PowerShell y comprobá:
   ```
   node -v
   ```
   **Debería verse** un número como `v22.x.x`.
3. Entrá a la carpeta del proyecto (la que contiene `package.json`):
   ```
   cd "<ruta a la carpeta gym-kiosk>"
   ```
4. Instalá las dependencias:
   ```
   npm.cmd install
   ```
   **Debería verse** el final con "added ... packages". Los avisos amarillos sobre "deprecated" o "vulnerabilities" no impiden seguir.

### 2.6 Cargar las claves en tu computadora y crear los usuarios
1. Copiá el archivo de ejemplo:
   ```
   Copy-Item .env.example .env.local
   ```
2. Abrí `.env.local` con el Bloc de notas y reemplazá los tres valores `REEMPLAZAR` / `TU-PROYECTO` por los que anotaste en 2.3. Guardá. Este archivo **nunca se sube a GitHub** (ya está excluido).
3. Definí los datos de los dos usuarios. Cada línea es un comando (reemplazá lo que está entre `<>` por correos y contraseñas **tuyos**, largas y distintas entre sí):
   ```
   $env:ADMIN_EMAIL = "<correo del administrador>"
   $env:ADMIN_PASSWORD = "<contraseña larga del administrador>"
   $env:KIOSK_EMAIL = "<correo del mostrador>"
   $env:KIOSK_PASSWORD = "<contraseña larga del mostrador>"
   ```
4. Creá los usuarios:
   ```
   npm.cmd run create-users
   ```
   **Debería verse** "Creado admin: ..." y "Creado kiosk: ...". Si ya existían dirá "Actualizado" (sirve también para cambiar una contraseña).
5. Borrá las contraseñas de la sesión:
   ```
   Remove-Item Env:ADMIN_PASSWORD, Env:KIOSK_PASSWORD
   ```
6. Comprobación: en Supabase, **Authentication > Users** debería listar los dos correos.

### 2.7 Antes del uso real: pasar Supabase a Pro
Para las pruebas alcanza con Free. Con ventas reales conviene Pro, por los backups y para que el proyecto no se pause.

1. Abrí la facturación de la organización: en el panel, tu organización y su página **Billing** (<https://supabase.com/dashboard/org/_/billing>). Elegí el plan **Pro** y cargá la tarjeta [los botones pueden haber cambiado].
2. En esa misma página, sección **Cost Control**, dejá **Spend Cap** activado (viene activado por defecto). Así no se te cobra más que el plan.
   **Debería verse** el plan Pro y el Spend Cap activado.
3. Comprobá que los backups están: **Database > Backups**.

---

## 3. Código en GitHub

En esta guía, Netlify no recibe el código desde tu computadora: lo toma de un repositorio de GitHub y publica cada vez que ese repositorio cambia.

1. Creá una cuenta en <https://github.com> (gratis) y confirmá el correo.
2. Instalá Git para Windows desde <https://git-scm.com/download/win> (todas las opciones por defecto). Cerrá y volvé a abrir PowerShell:
   ```
   git --version
   ```
   **Debería verse** `git version 2.x`.
3. En GitHub, botón **New repository** (el `+` de arriba a la derecha). Nombre `one-kiosco`, marcá **Public** (con Netlify Free, un repositorio privado solo publica commits de miembros del equipo de Netlify), **sin** README, sin .gitignore y sin licencia. Creá el repositorio. **Debería verse** una página con una dirección `https://github.com/<tu-usuario>/one-kiosco.git`.
4. En PowerShell, dentro de la carpeta del proyecto, configurá tu identidad (una sola vez en esta computadora):
   ```
   git config --global user.name "<tu nombre>"
   git config --global user.email "<tu correo de GitHub>"
   ```
5. Subí el proyecto:
   ```
   git init -b main
   git add .
   git status
   ```
   **Revisá la lista de `git status`: NO debe aparecer `.env.local` ni `node_modules`.** Sí debe aparecer `.env.example`. Si aparece `.env.local`, no sigas (ver paso 10).
   ```
   git commit -m "Primera version"
   git remote add origin https://github.com/<tu-usuario>/one-kiosco.git
   git push -u origin main
   ```
   La primera vez se abre una ventana para iniciar sesión en GitHub. **Debería verse** en GitHub el listado de archivos del proyecto.

---

## 4. Netlify: publicar la app

1. Entrá a <https://app.netlify.com> y creá la cuenta con **GitHub** (así quedan conectados).
2. Creá el proyecto: **Add new project > Import an existing project** [puede haber cambiado], elegí GitHub y el repositorio. Si no aparece, permití el acceso de Netlify a ese repositorio cuando lo pida.
3. No cambies la configuración de build: la define el archivo `netlify.toml` del proyecto (comando `npm run build`, carpeta `.next` y adaptador `@netlify/plugin-nextjs`). **No borres el adaptador:** sin él, la compilación termina bien pero todas las páginas dan "Page not found".
4. Antes de desplegar, en las variables de entorno (**Environment variables**) cargá **solo estas dos**:
   - `NEXT_PUBLIC_SUPABASE_URL` = la Project URL de 2.3.
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` = la publishable key de 2.3.

   **No cargues `SUPABASE_SECRET_KEY` en Netlify.** La app publicada no la usa; solo la usan los comandos que corrés en tu computadora. Menos lugares con la clave, menos riesgo.
5. Desplegá. **Debería verse** el despliegue como "Published" y una dirección `https://<nombre>.netlify.app`. Anotala.
6. Si cambiás una variable más adelante, hay que volver a desplegar desde **Deploys** [puede haber cambiado]. Las variables `NEXT_PUBLIC_` se incorporan al compilar.
7. **Sitio privado o público:** si el sitio está privado, Netlify pide iniciar sesión con la cuenta del equipo antes de mostrar la app. Sirve para las pruebas. Para la tablet y los celulares del personal hay que hacerlo público con el botón **Make public** de la barra que aparece abajo en el sitio. La app sigue pidiendo su propio usuario y contraseña.

---

## 5. Volver a Supabase: dirección definitiva

1. En Supabase, **Authentication > URL Configuration**.
2. En **Site URL** pegá la dirección de Netlify del paso 4.5 (`https://<nombre>.netlify.app`, o tu dominio cuando lo conectes).
3. En **Redirect URLs** agregá esa misma dirección. Guardá.
   **Debería verse** la dirección guardada. Si más adelante cambiás de dirección (por ejemplo al conectar un dominio), repetí este paso.

---

## 6. Prueba de humo en producción

Hacela con la dirección publicada, antes de dar la app por lista. Usá productos de prueba con precios claros y, al terminar, ajustá o desactivá lo que sobre.

1. Abrí la dirección en el navegador de la computadora. **Debería** llevarte a la pantalla de ingreso.
2. Ingresá con el usuario de **administración**. **Debería** abrir el kiosco y ver el menú de administración.
3. En Inventario, creá un producto de prueba con precio, costo y stock (por ejemplo 10).
4. Cerrá sesión e ingresá con el usuario de **mostrador**. **Debería** abrir el kiosco sin acceso al menú de administración (si probás la ruta `/admin/inventory`, te devuelve al kiosco).
5. **Abrí la caja** con un monto inicial de prueba.
6. Hacé una **venta** del producto de prueba en efectivo. **Debería** mostrar el comprobante y bajar el stock en 1.
7. Hacé una **venta al personal** (primero, con el usuario de administración, creá un empleado de prueba en Personal). **Debería** registrarse "a cuenta" y no sumar al total de la caja.
8. Desde el **celular**, ingresá con el usuario de administración, editá el producto y **subí una foto** con la cámara. El navegador pide permiso de cámara: aceptalo. **Debería** verse la foto en la tarjeta del producto.
9. **Cerrá la caja** y revisá el resumen: el total vendido debe coincidir con tus ventas de prueba (la venta al personal aparece aparte).
10. Como administración, revisá los historiales: **Ventas**, **Movimientos de stock** y **Cajas**. Cada venta de prueba debe figurar.
11. En el celular, apagá el wifi y los datos un momento con la app abierta. **Debería** verse el aviso "Sin conexión" arriba. Al volver internet, desaparece. Con la conexión caída no se puede cobrar: la app lo dice y no pierde el carrito.
12. Volvé a Supabase y ejecutá desde tu computadora `npm.cmd run backup:images` (ver paso 9). **Debería** crearse una carpeta con la foto que subiste.

Si algo falla, ver "Qué mirar si algo falla" en el paso 9.

---

## 7. Instalar en celulares

La app se instala como un ícono más (con pantalla completa). Necesita internet para funcionar: no guarda datos ni ventas sin conexión.

**Android (Chrome)**
1. Abrí la dirección en Chrome e ingresá.
2. Menú de tres puntos arriba a la derecha > **Instalar app** o **Agregar a la pantalla principal** [el texto varía según la versión].
3. Confirmá. **Debería** aparecer el ícono "One Kiosco" (una "O" blanca sobre negro) y abrirse sin barra del navegador.

**iPhone (Safari; desde otro navegador puede variar)**
1. Abrí la dirección en Safari e ingresá.
2. Tocá el botón **Compartir** (cuadrado con flecha hacia arriba) > **Agregar a pantalla de inicio**.
3. Dejá el nombre "One Kiosco" y tocá **Agregar**. **Debería** aparecer el ícono y abrirse a pantalla completa.

Si tras instalar querés cambiar de usuario o cerrar sesión, usá el menú de usuario dentro de la app.

---

## 8. Dominio propio (opcional)

1. Comprá el dominio en un registrador de tu elección (el precio vigente de `.com` y el arancel de NIC Argentina para `.com.ar` no se pudieron verificar: consultalos).
2. En Netlify: proyecto > **Domain management** [puede haber cambiado] > agregá tu dominio, por ejemplo `kiosco.<tu-dominio>`.
3. Netlify muestra qué registro DNS crear (normalmente un `CNAME` para un subdominio, o registros `A` para el dominio raíz). Cargalo en el panel DNS de tu registrador, tal cual lo indica Netlify.
4. Esperá unos minutos (a veces horas). **Debería verse** el dominio activo y con HTTPS.
5. Repetí el **paso 5** con la dirección nueva. Los celulares con la app instalada con la dirección vieja conviene reinstalarlos.

---

## 9. Operación

### Publicar un cambio
1. Con los archivos modificados, en PowerShell, dentro de la carpeta del proyecto:
   ```
   git add .
   git status
   git commit -m "<qué cambiaste>"
   git push
   ```
2. Netlify detecta el cambio en `main` y despliega solo. En **Deploys** debería verse un despliegue nuevo como "Published" en pocos minutos. Si falla, el anterior sigue publicado.
   **Importante:** con Netlify Free y el repositorio privado, solo se publican los commits de miembros del equipo de Netlify. Por eso este repositorio es público: no subas claves, contraseñas ni datos del gimnasio.
3. Si el cambio incluye un archivo nuevo en `supabase\migrations\`, ejecutalo primero en el **SQL Editor** de Supabase (no se aplica solo).

### Backup de fotos (`backup:images`)
Los backups de Supabase (solo en el plan Pro) **no incluyen las fotos** del bucket `product-images`.
```
npm.cmd run backup:images
```
Descarga todas las fotos a `backups\imagenes-AAAA-MM-DD` dentro del proyecto (esa carpeta no se sube a GitHub). Es solo lectura. Frecuencia sugerida: **una vez por semana** y después de cargar muchas fotos. Copiá la carpeta a un disco externo o a tu nube personal.
**Debería verse** "Listo: N de N archivos guardados".

### Restaurar un backup de Supabase
**Solo con Supabase Pro:** el plan Free no tiene copias para restaurar. Lo hacés solo si se dañaron o se perdieron datos.
1. **Database > Backups** (copias programadas "scheduled"). Elegí el backup anterior más cercano al momento del problema y confirmá la restauración [el nombre del botón puede haber cambiado].
2. Durante la restauración el proyecto **no está disponible** y se pierde lo cargado después de esa copia: avisá en el mostrador y anotá las ventas a mano.
3. Las contraseñas de roles personalizados de la base no se restauran; esta app no usa ninguno.
4. Las **fotos no vuelven** con el backup. Si faltan, subilas de nuevo a **Storage > product-images** respetando las carpetas de la copia local [puede haber cambiado], o editá cada producto y cargá la foto otra vez.

### Qué mirar si algo falla
- **Pantalla de error o "Falta la variable de entorno ...":** falta una variable en Netlify (**Environment variables**). Cargala y redesplegá.
- **No se puede ingresar:** revisá en **Authentication > Users** que el usuario exista; volvé a correr `create-users` para restablecer la contraseña. Al cambiar un rol hay que cerrar sesión y volver a entrar.
- **"Build blocked: Unrecognized Git contributor" en Netlify:** el autor del commit no es miembro del equipo de Netlify. El sitio sigue con la versión anterior. Revisá con qué correo se hizo el commit (`git log -1`) y quiénes son miembros del equipo.
- **"Page not found" de Netlify en todas las páginas:** falta el adaptador de Next.js. Revisá que `netlify.toml` esté en el repositorio con `@netlify/plugin-nextjs` y volvé a desplegar.
- **Netlify pide iniciar sesión antes de mostrar la app:** el sitio está privado (ver 4.7).
- **La app no carga datos:** mirá si Supabase está en pausa (en Free pasa tras una semana sin actividad; se reactiva desde su panel) o con problemas (<https://status.supabase.com>) y **Settings > Usage**.
- **Errores del servidor:** Netlify > proyecto > **Logs & metrics > Functions** [puede haber cambiado]; mirá los de los últimos minutos.
- **Se instaló pero se ve una versión vieja:** cerrá la app por completo y volvé a abrirla; la app no guarda copias de páginas.

---

## 10. Qué nunca se debe compartir ni subir

**Nunca** compartas, pegues en chats, mails, capturas ni subas a GitHub:
- La **secret key** (`sb_secret_...` o `service_role`).
- El archivo `.env.local`.
- La contraseña de la base de datos y las contraseñas de los usuarios.

Sí es seguro que viajen en la app la Project URL y la publishable key.

Antes de cada `git push`, `git status` no debe listar `.env.local`.

**Si una clave se filtra** (por ejemplo la subiste a GitHub o la mandaste por error):
1. Entrá a Supabase > **Settings > API Keys**, generá una **secret key nueva** y **eliminá la anterior** [los botones pueden haber cambiado]. Con eso la filtrada deja de servir.
2. Actualizá `SUPABASE_SECRET_KEY` en tu `.env.local`.
3. Si también se filtró la publishable key o la URL, no es grave por sí sola, pero podés rotarla igual y actualizarla en Netlify (**Environment variables**), y luego volver a desplegar.
4. Cambiá las contraseñas de los usuarios (`npm.cmd run create-users` las actualiza) y la de la base de datos (**Database > Settings** [puede haber cambiado]).
5. Si el archivo llegó a GitHub, borrarlo del repositorio **no alcanza**: ya hay que considerar la clave comprometida, por eso el paso 1 es obligatorio.
6. Revisá en Supabase **Authentication > Users** y los historiales de la app por movimientos que no reconozcas.
