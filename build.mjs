#!/usr/bin/env node
// Builds dist/ from content/*.json + static files.
// Usage: node build.mjs
// Optional env: CONTENT_DIR (default content/), OUT_DIR (default dist/),
// CMS_AUTH_BASE_URL (https URL of the editor login worker, written to dist/admin/config.json).
// The /admin editor is compiled first with `npm run build:admin` (admin-app/ → admin-app/dist/).
import { readFileSync, writeFileSync, mkdirSync, cpSync, existsSync, rmSync, readdirSync } from 'node:fs';
import { join, dirname, resolve, relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const CONTENT = process.env.CONTENT_DIR ? resolve(process.env.CONTENT_DIR) : join(ROOT, 'content');
const DEFAULT_DIST = join(ROOT, 'dist');
const DIST = process.env.OUT_DIR ? resolve(process.env.OUT_DIR) : DEFAULT_DIST;
const ADMIN_BUILD = join(ROOT, 'admin-app', 'dist');
// Marker left in every build output: only an OUT_DIR carrying it may be wiped.
const BUILD_MARKER = '.ecu-landing-build';

// DIST is wiped before building: it can never be (or contain) the project or the content.
const isInside = (child, parent) => {
  const rel = relative(parent, child);
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
};
if ([ROOT, CONTENT].some(dir => isInside(dir, DIST))) {
  console.error(`Error de configuración: OUT_DIR no puede ser ni contener el proyecto o content/ (recibido: ${DIST})`);
  process.exit(1);
}
// Outside the default dist/, only an empty directory or a previous output of this build is wiped.
if (DIST !== DEFAULT_DIST && existsSync(DIST)) {
  let entries = [];
  try { entries = readdirSync(DIST); } catch {
    console.error(`Error de configuración: OUT_DIR debe ser un directorio (recibido: ${DIST})`);
    process.exit(1);
  }
  if (entries.length && !entries.includes(BUILD_MARKER)) {
    console.error(`Error de configuración: OUT_DIR ya existe, no está vacío y no es una salida de este build; no se borrará (recibido: ${DIST})`);
    process.exit(1);
  }
}

const read = p => JSON.parse(readFileSync(join(CONTENT, p), 'utf8'));
const site = read('site.json');
const idx = read('index.json');

// ---------- Content validation ----------
// Checks everything the templates use unconditionally, so a broken edit fails with a clear
// message instead of a TypeError halfway through.

const WHY_ICONS = ['heart', 'wallet', 'pin', 'cal', 'team', 'home', 'clock', 'car', 'train', 'user', 'star'];
const SPEC_ICONS = ['fono', 'to', 'psi', 'psp', 'nut', 'ados'];
const COLORS = ['sky', 'navy', 'violet', 'green'];

const errors = [];
const getPath = (obj, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
const need = (obj, file, kind, paths) => {
  for (const path of paths) {
    const v = getPath(obj, path);
    const where = `content/${file} → ${path}`;
    if (kind === 'string' && typeof v !== 'string') errors.push(`${where} debe ser un texto`);
    if (kind === 'list' && !Array.isArray(v)) errors.push(`${where} debe ser una lista`);
  }
};
const needEach = (obj, file, listPath, fields, extra) => {
  const list = getPath(obj, listPath);
  if (!Array.isArray(list)) return errors.push(`content/${file} → ${listPath} debe ser una lista`);
  if (!list.length) errors.push(`content/${file} → ${listPath} debe tener al menos un elemento`);
  list.forEach((item, i) => {
    for (const f of fields) {
      if (typeof item?.[f] !== 'string') errors.push(`content/${file} → ${listPath}[${i + 1}].${f} debe ser un texto`);
    }
    extra?.(item, `content/${file} → ${listPath}[${i + 1}]`);
  });
};
const oneOf = (field, allowed) => (item, where) => {
  if (item && !allowed.includes(item[field])) errors.push(`${where}.${field} debe ser uno de: ${allowed.join(', ')}`);
};
const both = (...checks) => (item, where) => checks.forEach(c => c(item, where));

need(site, 'site.json', 'string', ['brand', 'domain', 'themeColor', 'skipLink', 'navCta', 'footer.legal',
  'whatsapp.number', 'whatsapp.display', 'whatsapp.bookingMessage', 'whatsapp.floatLabel']);
needEach(site, 'site.json', 'nav', ['label', 'href']);
if (typeof site.whatsapp?.number === 'string' && !/^\d{8,15}$/.test(site.whatsapp.number)) {
  errors.push('content/site.json → whatsapp.number: solo dígitos con código de país, sin + ni espacios (ej.: 56912345678)');
}

need(idx, 'index.json', 'string', [
  ...['title', 'description', 'ogTitle', 'ogDescription', 'ogImageAlt', 'canonical'].map(f => `meta.${f}`),
  ...['eyebrow', 'title', 'titleHighlight', 'lead', 'ctaPrimary', 'ctaSecondary', 'ctaSecondaryHref', 'image.src', 'image.alt'].map(f => `hero.${f}`),
  'about.title', 'about.titleHighlight', 'about.lead',
  'why.heading', 'why.intro', 'specialties.heading', 'specialties.intro',
  'spaces.heading', 'spaces.headingHighlight', 'spaces.intro',
  ...['eyebrow', 'heading', 'headingHighlight', 'intro', 'bodyBold', 'body', 'signatureName', 'signatureRole', 'photo.src', 'photo.alt'].map(f => `story.${f}`),
  'team.heading', 'team.headingHighlight', 'team.intro',
  ...['heading', 'headingHighlight', 'intro', 'scoreLabel', 'score', 'count', 'linkText', 'linkHref'].map(f => `reviews.${f}`),
  ...['heading', 'headingHighlight', 'intro', 'locationTitle', 'address', 'addressNote', 'mapQuery', 'hoursTitle', 'hours',
    'whatsappTitle', 'whatsappNote', 'instagramTitle', 'instagramHandle', 'instagramHref', 'instagramNote',
    'parkingTitle', 'parkingText', 'mapLinkText'].map(f => `contact.${f}`),
  'cta.heading', 'cta.text', 'cta.button', 'cta.whatsappMessage'
]);
needEach(idx, 'index.json', 'hero.facts', ['value', 'text']);
needEach(idx, 'index.json', 'why.items', ['icon', 'title', 'text'], oneOf('icon', WHY_ICONS));
needEach(idx, 'index.json', 'specialties.items', ['icon', 'color', 'name'], both(oneOf('icon', SPEC_ICONS), oneOf('color', COLORS)));
needEach(idx, 'index.json', 'spaces.photos', ['src', 'alt', 'caption']);
needEach(idx, 'index.json', 'team.members', ['name', 'role', 'photo']);
needEach(idx, 'index.json', 'reviews.items', ['name', 'color', 'text'], oneOf('color', COLORS));

// Links: only anchors, site paths, https, mailto and tel (no javascript:, data:, http:).
const SAFE_HREF = /^(#|\/(?!\/)|https:\/\/|mailto:|tel:)/i;
const checkHrefs = (value, file, path) => {
  if (Array.isArray(value)) return value.forEach((v, i) => checkHrefs(v, file, `${path}[${i + 1}]`));
  if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      const p = path ? `${path}.${k}` : k;
      if (/href$/i.test(k) && typeof v === 'string' && !SAFE_HREF.test(v)) {
        errors.push(`content/${file} → ${p}: enlace no permitido (usa #seccion, /ruta, https://, mailto: o tel:)`);
      } else checkHrefs(v, file, p);
    }
  }
};
checkHrefs(site, 'site.json', '');
checkHrefs(idx, 'index.json', '');
// Images live in the site itself: a path under /assets/.
const SAFE_IMG = /^\/assets\/[\w./-]+$/;
const imgs = [
  ['hero.image.src', idx.hero?.image?.src], ['story.photo.src', idx.story?.photo?.src],
  ...(Array.isArray(idx.spaces?.photos) ? idx.spaces.photos.map((p, i) => [`spaces.photos[${i + 1}].src`, p?.src]) : []),
  ...(Array.isArray(idx.team?.members) ? idx.team.members.map((m, i) => [`team.members[${i + 1}].photo`, m?.photo]) : [])
];
for (const [path, src] of imgs) {
  if (typeof src === 'string' && (!SAFE_IMG.test(src) || src.includes('..'))) {
    errors.push(`content/index.json → ${path}: la imagen debe ser una ruta /assets/… del sitio`);
  }
}
for (const [obj, file, path] of [[site, 'site.json', 'domain'], [idx, 'index.json', 'meta.canonical']]) {
  const v = getPath(obj, path);
  if (typeof v === 'string' && !/^https:\/\//.test(v)) errors.push(`content/${file} → ${path} debe empezar con https://`);
}

if (errors.length) {
  console.error(`Error de contenido (${errors.length}):\n- ${errors.join('\n- ')}`);
  process.exit(1);
}

// ---------- Editor login URL ----------

const cmsAuthBaseUrl = process.env.CMS_AUTH_BASE_URL?.trim();
if (cmsAuthBaseUrl) {
  let valid = false;
  try { valid = new URL(cmsAuthBaseUrl).protocol === 'https:'; } catch { valid = false; }
  if (!valid) {
    console.error(`Error de configuración: CMS_AUTH_BASE_URL debe ser una URL https:// (recibido: ${cmsAuthBaseUrl})`);
    process.exit(1);
  }
} else if (process.env.WORKERS_CI === '1' && process.env.WORKERS_CI_BRANCH === 'main') {
  // In production an editor without login is useless: better a failed deploy than a silently broken one.
  console.error('Error de configuración: CMS_AUTH_BASE_URL es obligatoria en el build de producción (Cloudflare, rama main). Defínela en Settings → Build → Variables and secrets.');
  process.exit(1);
}

if (!existsSync(join(ADMIN_BUILD, 'index.html'))) {
  console.error('Error de configuración: falta el editor compilado (admin-app/dist). Corre `npm run build` (o `npm run build:admin` antes de `node build.mjs`).');
  process.exit(1);
}

// ---------- Helpers ----------

const esc = s => String(s)
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;');
// Multi-line text: one <br> per line break.
const lines = s => esc(s).split(/\r?\n/).join('<br>');
// Keeps hyphenated words (ADOS-2) on one line.
const nowrap = s => esc(s).replace(/(\S+-\S+)/g, '<span class="nowrap">$1</span>');
const tint = s => `<span class="tint">${esc(s)}</span>`;
const heading = (text, highlight) => `${lines(text)} ${tint(highlight)}`;
const use = id => `<svg><use href="#${id}"/></svg>`;
const ext = href => `href="${esc(href)}" target="_blank" rel="noopener"`;
const stars = n => use('i-star').repeat(n);

const wa = message => `https://wa.me/${site.whatsapp.number}${message ? `?text=${encodeURIComponent(message)}` : ''}`;
const bookHref = wa(site.whatsapp.bookingMessage);
const navLinks = site.nav.map(l => `<a href="${esc(l.href)}">${esc(l.label)}</a>`);
const year = new Date().getFullYear();
const sprite = readFileSync(join(ROOT, 'templates', 'sprite.svg'), 'utf8').trimEnd();
const c = idx.contact;
const mapEmbed = `https://www.google.com/maps/embed?origin=mfe&pb=!1m3!2m1!1s${encodeURIComponent(c.mapQuery).replaceAll('%20', '+').replaceAll('%2C', ',')}!6i16`;
const mapDirections = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(c.mapQuery)}`;
const canonical = idx.meta.canonical;
const ogImage = `${site.domain}${idx.hero.image.src}`;

const ld = JSON.stringify({
  '@context': 'https://schema.org',
  '@type': 'MedicalClinic',
  name: site.brand,
  url: canonical,
  description: idx.meta.description,
  image: ogImage,
  telephone: `+${site.whatsapp.number}`,
  address: { '@type': 'PostalAddress', streetAddress: c.address, addressCountry: 'CL' },
  sameAs: [c.instagramHref]
}, null, 2).replaceAll('<', '\\u003c');

// ---------- index.html ----------

const indexHtml = `<!DOCTYPE html>
<html lang="es-CL">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(idx.meta.title)}</title>
<meta name="description" content="${esc(idx.meta.description)}">
<meta name="theme-color" content="${esc(site.themeColor)}">
<link rel="canonical" href="${esc(canonical)}">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/assets/favicon-32.png" type="image/png" sizes="32x32">
<link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">
<meta property="og:type" content="website">
<meta property="og:locale" content="es_CL">
<meta property="og:site_name" content="${esc(site.brand)}">
<meta property="og:title" content="${esc(idx.meta.ogTitle)}">
<meta property="og:description" content="${esc(idx.meta.ogDescription)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:image" content="${esc(ogImage)}">
<meta property="og:image:alt" content="${esc(idx.meta.ogImageAlt)}">
<meta name="twitter:card" content="summary_large_image">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Lexend:wght@400;500;600;700&family=Nunito+Sans:opsz,wght@6..12,400;6..12,600;6..12,700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/tokens.css">
<link rel="stylesheet" href="/styles.css">
<script type="application/ld+json">
${ld}
</script>
</head>
<body>
${sprite}

<a class="skip" href="#main">${esc(site.skipLink)}</a>

<header class="site-header">
  <div class="wrap header-inner">
    <a href="#inicio" class="brand" aria-label="${esc(site.brand)}, inicio"><img src="/assets/logo.png" alt="${esc(site.brand)}" width="138" height="73"></a>
    <nav class="nav" aria-label="Principal">
${navLinks.map((a, i) => `      ${i === 0 ? a.replace('<a ', '<a class="is-active" ') : a}`).join('\n')}
    </nav>
    <a class="btn btn-solid btn-sm" ${ext(bookHref)}>${use('i-wa')}${esc(site.navCta)}</a>
    <button class="menu-toggle" aria-expanded="false" aria-controls="mobile-nav" aria-label="Abrir menú"><span></span><span></span></button>
  </div>
  <nav id="mobile-nav" class="mobile-nav" aria-label="Móvil" hidden>
    ${navLinks.join('')}
  </nav>
</header>

<main id="main">

<section class="hero" id="inicio">
  <div class="wrap hero-grid">
    <div class="hero-copy">
      <p class="eyebrow">${esc(idx.hero.eyebrow)}</p>
      <h1>${heading(idx.hero.title, idx.hero.titleHighlight)}</h1>
      <p class="lead">${esc(idx.hero.lead)}</p>
      <div class="actions">
        <a class="btn btn-solid" ${ext(bookHref)}>${use('i-wa')}${esc(idx.hero.ctaPrimary)}</a>
        <a class="btn btn-ghost" href="${esc(idx.hero.ctaSecondaryHref)}">${esc(idx.hero.ctaSecondary)}</a>
      </div>
      <ul class="hero-facts">
${idx.hero.facts.map(f => `        <li><strong>${esc(f.value)}</strong> ${esc(f.text)}</li>`).join('\n')}
      </ul>
    </div>
    <div class="hero-media">
      <span class="plate plate-navy" aria-hidden="true"></span>
      <span class="plate plate-sky" aria-hidden="true"></span>
      <img src="${esc(idx.hero.image.src)}" alt="${esc(idx.hero.image.alt)}" width="1260" height="450">
    </div>
  </div>
</section>

<section class="about">
  <div class="wrap narrow center">
    <h2>${heading(idx.about.title, idx.about.titleHighlight)}</h2>
    <p class="lead">${esc(idx.about.lead)}</p>
  </div>
</section>

<section class="why">
  <div class="wrap">
    <div class="panel">
      <div class="center head">
        <h2>${esc(idx.why.heading)}</h2>
        <p>${esc(idx.why.intro)}</p>
      </div>
      <ul class="why-grid">
${idx.why.items.map(w => `        <li><span class="ico">${use(`i-${w.icon}`)}</span><div><h3>${esc(w.title)}</h3><p>${esc(w.text)}</p></div></li>`).join('\n')}
      </ul>
    </div>
  </div>
</section>

<section class="specs" id="especialidades">
  <div class="wrap">
    <div class="center head">
      <h2>${esc(idx.specialties.heading)}</h2>
      <p>${esc(idx.specialties.intro)}</p>
    </div>
    <div class="carousel" data-carousel>
      <button class="nav-btn prev" aria-label="Anterior">${use('i-left')}</button>
      <ul class="track spec-track">
${idx.specialties.items.map(s => `        <li class="spec"><svg class="c-${s.color}"><use href="#s-${s.icon}"/></svg><h3>${nowrap(s.name)}</h3></li>`).join('\n')}
      </ul>
      <button class="nav-btn next" aria-label="Siguiente">${use('i-right')}</button>
    </div>
  </div>
</section>

<section class="spaces" id="espacios">
  <div class="wrap">
    <div class="panel">
      <div class="center head">
        <h2>${heading(idx.spaces.heading, idx.spaces.headingHighlight)}</h2>
        <p>${esc(idx.spaces.intro)}</p>
      </div>
      <div class="gallery">
${idx.spaces.photos.map((p, i) => `        <figure${i === 0 ? ' class="g-main"' : ''}><img src="${esc(p.src)}" alt="${esc(p.alt)}" loading="lazy"><figcaption>${esc(p.caption)}</figcaption></figure>`).join('\n')}
      </div>
    </div>
  </div>
</section>

<section class="story" id="nosotros">
  <div class="wrap story-grid">
    <figure class="story-photo"><img src="${esc(idx.story.photo.src)}" alt="${esc(idx.story.photo.alt)}" loading="lazy"></figure>
    <div class="story-copy">
      <p class="eyebrow">${esc(idx.story.eyebrow)}</p>
      <h2>${heading(idx.story.heading, idx.story.headingHighlight)}</h2>
      <p>${esc(idx.story.intro)}</p>
      <p><strong>${esc(idx.story.bodyBold)}</strong> ${esc(idx.story.body)}</p>
      <div class="signature">
        ${use('i-user')}
        <div><strong>${esc(idx.story.signatureName)}</strong><span>${esc(idx.story.signatureRole)}</span></div>
      </div>
    </div>
  </div>
</section>

<section class="team">
  <div class="wrap team-grid">
    <div class="team-copy">
      <h2>${heading(idx.team.heading, idx.team.headingHighlight)}</h2>
      <p>${esc(idx.team.intro)}</p>
    </div>
    <div class="carousel" data-carousel>
      <button class="nav-btn prev" aria-label="Anterior">${use('i-left')}</button>
      <ul class="track team-track">
${idx.team.members.map(m => `        <li class="member"><img src="${esc(m.photo)}" alt="" loading="lazy"><h3>${esc(m.name)}</h3><p>${esc(m.role)}</p></li>`).join('\n')}
      </ul>
      <button class="nav-btn next" aria-label="Siguiente">${use('i-right')}</button>
    </div>
  </div>
</section>

<section class="reviews">
  <div class="wrap">
    <div class="panel">
      <div class="center head">
        <h2>${heading(idx.reviews.heading, idx.reviews.headingHighlight)}</h2>
        <p>${esc(idx.reviews.intro)}</p>
      </div>
      <div class="reviews-grid">
        <div class="score">
          <p class="score-label">${esc(idx.reviews.scoreLabel)}</p>
          <p class="score-num">${esc(idx.reviews.score)}</p>
          <p class="stars" aria-label="${esc(idx.reviews.score)} de 5 estrellas">${stars(5)}</p>
          <p class="muted">${esc(idx.reviews.count)}</p>
        </div>
        <ul class="review-list">
${idx.reviews.items.map(r => `          <li class="review"><div class="who"><span class="av${r.color === 'navy' ? '' : ` av-${r.color}`}">${esc([...r.name.trim()][0] ?? '')}</span><div><strong>${esc(r.name)}</strong><span class="stars sm" aria-label="5 estrellas">${stars(5)}</span></div></div><p>${esc(r.text)}</p></li>`).join('\n')}
        </ul>
      </div>
      <p class="center"><a class="btn btn-ghost" ${ext(idx.reviews.linkHref)}>${esc(idx.reviews.linkText)}${use('i-ext')}</a></p>
    </div>
  </div>
</section>

<section class="contact" id="contacto">
  <div class="wrap">
    <div class="panel">
      <div class="center head">
        <h2>${heading(c.heading, c.headingHighlight)}</h2>
        <p>${esc(c.intro)}</p>
      </div>
      <div class="contact-grid">
        <ul class="info">
          <li>${use('i-pin')}<div><h3>${esc(c.locationTitle)}</h3><p>${esc(c.address)}</p><p class="muted">${esc(c.addressNote)}</p></div></li>
          <li>${use('i-clock')}<div><h3>${esc(c.hoursTitle)}</h3><p>${lines(c.hours)}</p></div></li>
          <li>${use('i-wa')}<div><h3>${esc(c.whatsappTitle)}</h3><p><a ${ext(wa())}>${esc(site.whatsapp.display)}</a></p><p class="muted">${esc(c.whatsappNote)}</p></div></li>
          <li>${use('i-ig')}<div><h3>${esc(c.instagramTitle)}</h3><p><a ${ext(c.instagramHref)}>${esc(c.instagramHandle)}</a></p><p class="muted">${esc(c.instagramNote)}</p></div></li>
          <li>${use('i-car')}<div><h3>${esc(c.parkingTitle)}</h3><p>${esc(c.parkingText)}</p></div></li>
        </ul>
        <div class="map">
          <iframe title="Mapa de ${esc(site.brand)}" src="${esc(mapEmbed)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>
          <a class="map-link" ${ext(mapDirections)}>${use('i-pin')}${esc(c.mapLinkText)}</a>
        </div>
      </div>
    </div>
  </div>
</section>

<section class="cta">
  <div class="wrap">
    <div class="cta-band">
      <svg class="cta-ico" aria-hidden="true"><use href="#i-team"/></svg>
      <div>
        <h2>${esc(idx.cta.heading)}</h2>
        <p>${esc(idx.cta.text)}</p>
      </div>
      <a class="btn btn-light" ${ext(wa(idx.cta.whatsappMessage))}>${use('i-wa')}${esc(idx.cta.button)}</a>
    </div>
  </div>
</section>

</main>

<footer class="site-footer">
  <div class="wrap footer-inner">
    <img src="/assets/logo.png" alt="${esc(site.brand)}" width="104" height="55">
    <nav aria-label="Pie de página">
      ${navLinks.join('')}
    </nav>
    <p class="muted">${esc(site.footer.legal.replaceAll('{year}', String(year)))}</p>
  </div>
</footer>

<a class="wa-float" ${ext(wa())} aria-label="${esc(site.whatsapp.floatLabel)}">${use('i-wa')}</a>

<script src="/main.js" defer></script>
</body>
</html>
`;

// ---------- Emit dist/ ----------

if (existsSync(DIST)) rmSync(DIST, { recursive: true });
mkdirSync(DIST, { recursive: true });

writeFileSync(join(DIST, 'index.html'), indexHtml);

const statics = ['404.html', '_headers', 'robots.txt', 'sitemap.xml', 'tokens.css', 'styles.css', 'main.js', 'favicon.ico', 'assets'];
for (const item of statics) {
  const src = join(ROOT, item);
  if (!existsSync(src)) throw new Error(`Falta el archivo estático: ${item}`);
  cpSync(src, join(DIST, item), { recursive: true });
}

// Content editor: the compiled app plus its login configuration.
cpSync(ADMIN_BUILD, join(DIST, 'admin'), { recursive: true });
writeFileSync(join(DIST, 'admin', 'config.json'), JSON.stringify({ authBaseUrl: cmsAuthBaseUrl || null }, null, 2) + '\n');
if (!cmsAuthBaseUrl) {
  console.warn('Aviso: CMS_AUTH_BASE_URL no está definida; el login del editor (/admin) no funcionará hasta configurarla en Cloudflare.');
}
writeFileSync(join(DIST, BUILD_MARKER), 'Generado por build.mjs. Este directorio se borra completo en cada build.\n');
// Wrangler does not publish what .assetsignore lists: the marker is for the build only.
writeFileSync(join(DIST, '.assetsignore'), `${BUILD_MARKER}\n.assetsignore\n`);

console.log(`OK: dist/ generado (index.html ${indexHtml.length} bytes)`);
