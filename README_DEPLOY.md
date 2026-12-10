# Publicar ECU Salud Integral

Landing de una página generada desde `content/*.json` y publicada como **Cloudflare Worker con archivos estáticos** (Workers Builds), igual que landingconvierte. Todo vive en la cuenta de GitHub **danytrox** (repositorio `danytrox/ecu-landing`).

## Estructura

- `content/site.json`: marca, WhatsApp, menú y pie. `content/index.json`: textos, fotos y SEO de cada sección.
- `build.mjs`: plantilla HTML. Valida el contenido y arma `dist/` (página, estáticos y editor). Si un enlace, una imagen o el número de WhatsApp no son válidos, el build falla con un mensaje claro y el sitio publicado no cambia.
- `templates/sprite.svg`: íconos de la página.
- `tokens.css`, `styles.css`, `main.js`, `assets/`: estilos, comportamiento y fotos.
- `admin-app/`: editor de contenido `/admin` (React + Vite + Tailwind + shadcn/ui).
- `worker/`: proxy OAuth de GitHub para el login del editor.
- `_headers`: cabeceras de seguridad (CSP, HSTS…). `404.html`, `robots.txt`, `sitemap.xml`.
- `wrangler.jsonc`: Worker `ecu-landing`, sirve `./dist`.

Probar en local (Node 22):

```bash
npm ci
npm run build                          # editor + sitio en dist/
npm test                               # build, validaciones, cabeceras, editor y worker
python3 -m http.server --directory dist   # http://localhost:8000/
npm run dev:admin                      # editor en modo local: http://localhost:5173/admin/
```

## Configuración única en Cloudflare y GitHub

1. **Worker del sitio** (Workers & Pages → Create application → **Import a repository**):
   - Repositorio: `danytrox/ecu-landing`, rama `main`. Si GitHub no lo muestra, en la app "Cloudflare Workers and Pages" de la cuenta danytrox dale acceso a este repositorio.
   - Nombre del proyecto: `ecu-landing` (tiene que coincidir con `wrangler.jsonc`).
   - Build command: `npm ci && npm run build`. Deploy command: `npx wrangler deploy`.
   - Variables de build: `NODE_VERSION=22` y `CMS_AUTH_BASE_URL` (paso 4). Sin `CMS_AUTH_BASE_URL` el build de `main` falla a propósito.
2. **Worker OAuth** (desde `worker/`):

   ```bash
   cd worker
   npx wrangler@3 login
   npx wrangler@3 deploy      # → https://ecu-landing-cms-auth.<cuenta>.workers.dev
   ```

3. **OAuth App en GitHub, en la cuenta danytrox** (Settings → Developer settings → OAuth Apps → New OAuth App):
   - Name: `ECU Editor`
   - Homepage URL: la URL del sitio.
   - Authorization callback URL: `<URL del Worker OAuth>/callback`

   Después guarda las credenciales en el Worker:

   ```bash
   npx wrangler@3 secret put GITHUB_CLIENT_ID
   npx wrangler@3 secret put GITHUB_CLIENT_SECRET
   ```

4. **Conectar el editor con el login**: en el Worker `ecu-landing` → Settings → Build → Variables and secrets, crea `CMS_AUTH_BASE_URL` con la URL del Worker OAuth y vuelve a desplegar.
5. **Dominio**: en el Worker `ecu-landing` → Settings → Domains & Routes → Add → Custom domain (hoy `ecusaludintegral.landingconvierte.cl`). Después actualiza el dominio en estos lugares:
   - `ALLOWED_ORIGIN` en `worker/wrangler.toml` (y `npx wrangler@3 deploy` de nuevo);
   - `domain` y `meta.canonical` en el contenido (desde el editor, con **Opciones avanzadas**);
   - `robots.txt` y `sitemap.xml`;
   - la Homepage URL de la OAuth App.
6. **Proteger `main`** en GitHub (Settings → Rules → Rulesets): sin borrado ni force-push.

## Editar el contenido (control de cambios)

El editor queda en `<sitio>/admin/`: se entra con GitHub, se elige la sección, se editan los textos y se presiona **Publicar cambios**. Cada cambio queda como un commit en `main` (`content: update content/<archivo>.json`), con autor e historial en GitHub, y Cloudflare vuelve a publicar solo (alrededor de 1 minuto). Para deshacer un cambio basta revertir ese commit.

Solo pueden publicar cuentas de GitHub con permiso de escritura en el repositorio (el editor lo comprueba al entrar). El login pide el permiso `public_repo`, por eso el repositorio es público: no guardes secretos en él.

Las fotos se cambian desde el mismo editor con **Subir imagen** (JPG, PNG o WebP, hasta 15 MB). El navegador achica la foto a 1600 px como máximo y la sube de inmediato como un commit propio a `assets/uploads/` (`content: upload assets/uploads/<nombre>.jpg`); el campo queda apuntando a la foto nueva. Para que aparezca en el sitio hay que **Publicar cambios** igual que con los textos. Una foto subida y nunca publicada queda en `assets/uploads/` sin usarse; se puede borrar del repositorio.
