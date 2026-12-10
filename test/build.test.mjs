// Build safety net: every build runs against a temporary copy of the content and a temporary
// OUT_DIR, never the repo's own content/ or dist/. Needs the compiled editor (admin-app/dist):
// run `npm run build` first.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PAGES } from '../admin-app/src/lib/schema.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = join(ROOT, 'build.mjs');
const FIXTURES = join(ROOT, 'test', 'fixtures');
const tmpDirs = [];
after(() => { for (const d of tmpDirs) rmSync(d, { recursive: true, force: true }); });

// Copies `contentFrom` to a temporary directory, applies `mutate` and runs the build.
function build({ mutate = () => {}, env = {}, contentFrom = join(ROOT, 'content') } = {}) {
  const tmp = mkdtempSync(join(tmpdir(), 'ecu-build-'));
  tmpDirs.push(tmp);
  const contentDir = join(tmp, 'content');
  const outDir = join(tmp, 'dist');
  cpSync(contentFrom, contentDir, { recursive: true });
  const files = {};
  for (const name of ['site', 'index']) files[name] = JSON.parse(readFileSync(join(contentDir, `${name}.json`), 'utf8'));
  mutate(files);
  for (const [name, data] of Object.entries(files)) writeFileSync(join(contentDir, `${name}.json`), JSON.stringify(data, null, 2));
  const baseEnv = { ...process.env };
  for (const k of ['CMS_AUTH_BASE_URL', 'WORKERS_CI', 'WORKERS_CI_BRANCH']) delete baseEnv[k];
  const res = spawnSync(process.execPath, [BUILD], {
    env: { ...baseEnv, CONTENT_DIR: contentDir, OUT_DIR: outDir, ...env },
    encoding: 'utf8'
  });
  const page = p => readFileSync(join(outDir, p), 'utf8');
  return { ...res, outDir, page };
}

const failsWith = (mutate, pattern) => {
  const res = build({ mutate });
  assert.equal(res.status, 1, res.stdout);
  assert.match(res.stderr, pattern);
};

// ---------- Output ----------

// The expected page was generated from test/fixtures/content and reviewed against the original
// hand-written index.html (test/fixtures/original-index.html). Reviewed differences: absolute
// asset paths, added SEO tags (canonical, Open Graph, JSON-LD), escaped & in URLs, and the
// footer year coming from {year}.
test('frozen content renders exactly the reviewed page', () => {
  const res = build({ contentFrom: join(FIXTURES, 'content') });
  assert.equal(res.status, 0, res.stderr);
  const expected = readFileSync(join(FIXTURES, 'expected-index.html'), 'utf8')
    .replace('{YEAR}', String(new Date().getFullYear()));
  assert.equal(res.page('index.html'), expected);
});

test('dist/ only holds published files', () => {
  const res = build();
  assert.equal(res.status, 0, res.stderr);
  const published = new Set(['index.html', '404.html', '_headers', 'robots.txt', 'sitemap.xml', 'tokens.css',
    'styles.css', 'main.js', 'favicon.ico', 'assets', 'admin', '.ecu-landing-build', '.assetsignore']);
  assert.deepEqual(readdirSync(res.outDir).filter(f => !published.has(f)), []);
  for (const f of ['index.html', '404.html', '_headers', 'favicon.ico', 'admin/index.html', 'assets/logo.png', 'assets/favicon-32.png', 'assets/apple-touch-icon.png']) {
    assert.ok(existsSync(join(res.outDir, f)), `${f} missing`);
  }
  assert.match(res.page('.assetsignore'), /^\.ecu-landing-build$/m);
});

test('editor config carries CMS_AUTH_BASE_URL (null when unset)', () => {
  assert.deepEqual(JSON.parse(build().page('admin/config.json')), { authBaseUrl: null });
  const res = build({ env: { CMS_AUTH_BASE_URL: 'https://auth.example.workers.dev' } });
  assert.deepEqual(JSON.parse(res.page('admin/config.json')), { authBaseUrl: 'https://auth.example.workers.dev' });
});

test('edited content shows up on the page, escaped', () => {
  const res = build({ mutate: f => {
    f.index.hero.lead = 'Nuevo <b>texto</b> & más';
    f.index.team.members.push({ name: 'Ana Pérez', role: 'Nutricionista', photo: '/assets/team-nicole.jpg' });
    f.site.whatsapp.number = '56911112222';
    f.index.contact.hours = 'Lunes: 10:00\nMartes: 11:00';
  } });
  assert.equal(res.status, 0, res.stderr);
  const html = res.page('index.html');
  assert.match(html, /<p class="lead">Nuevo &lt;b&gt;texto&lt;\/b&gt; &amp; más<\/p>/);
  assert.match(html, /<h3>Ana Pérez<\/h3><p>Nutricionista<\/p>/);
  assert.match(html, /href="https:\/\/wa\.me\/56911112222\?text=/);
  assert.doesNotMatch(html, /56956433313/);
  assert.match(html, /Lunes: 10:00<br>Martes: 11:00/);
});

test('footer {year} becomes the current year', () => {
  const html = build().page('index.html');
  assert.match(html, new RegExp(`© ${new Date().getFullYear()} ECU Salud Integral`));
  assert.doesNotMatch(html, /\{year\}/);
});

// ---------- Content validation ----------

test('rejects unsafe links', () => {
  failsWith(f => { f.index.reviews.linkHref = 'javascript:alert(1)'; }, /reviews\.linkHref: enlace no permitido/);
  failsWith(f => { f.site.nav[0].href = 'http://inseguro.cl'; }, /nav\[1\]\.href: enlace no permitido/);
});

test('rejects images outside /assets/', () => {
  failsWith(f => { f.index.hero.image.src = 'https://otro.sitio/x.jpg'; }, /hero\.image\.src: la imagen debe ser una ruta \/assets\//);
  failsWith(f => { f.index.team.members[0].photo = '/assets/../build.mjs'; }, /team\.members\[1\]\.photo/);
});

test('rejects a malformed WhatsApp number', () => {
  failsWith(f => { f.site.whatsapp.number = '+56 9 5643 3313'; }, /whatsapp\.number: solo dígitos/);
});

test('rejects unknown icons and colors', () => {
  failsWith(f => { f.index.why.items[0].icon = 'rocket'; }, /why\.items\[1\]\.icon debe ser uno de/);
  failsWith(f => { f.index.specialties.items[0].color = 'red'; }, /specialties\.items\[1\]\.color debe ser uno de/);
});

test('rejects missing fields and empty lists', () => {
  failsWith(f => { delete f.index.hero.lead; }, /hero\.lead debe ser un texto/);
  failsWith(f => { f.index.team.members = []; }, /team\.members debe tener al menos un elemento/);
});

// ---------- Build guards ----------

test('production build (Workers Builds, main) requires CMS_AUTH_BASE_URL', () => {
  const res = build({ env: { WORKERS_CI: '1', WORKERS_CI_BRANCH: 'main' } });
  assert.equal(res.status, 1);
  assert.match(res.stderr, /CMS_AUTH_BASE_URL es obligatoria/);
  const preview = build({ env: { WORKERS_CI: '1', WORKERS_CI_BRANCH: 'feature' } });
  assert.equal(preview.status, 0, preview.stderr);
});

test('never wipes a non-empty OUT_DIR it did not create', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'ecu-outdir-'));
  tmpDirs.push(tmp);
  const out = join(tmp, 'keep');
  mkdirSync(out);
  writeFileSync(join(out, 'important.txt'), 'x');
  const res = spawnSync(process.execPath, [BUILD], { env: { ...process.env, OUT_DIR: out }, encoding: 'utf8' });
  assert.equal(res.status, 1);
  assert.match(res.stderr, /no se borrará/);
  assert.equal(readFileSync(join(out, 'important.txt'), 'utf8'), 'x');
});

// ---------- Security headers ----------

test('_headers: site CSP without inline scripts, editor CSP only talks to GitHub', () => {
  const res = build();
  const headers = res.page('_headers');
  const siteCsp = headers.match(/^\/\*\n[\s\S]*?Content-Security-Policy: (.*)$/m)[1];
  assert.doesNotMatch(siteCsp, /unsafe-inline|unsafe-eval/);
  assert.match(siteCsp, /frame-src https:\/\/www\.google\.com/);
  const adminCsp = headers.match(/^\/admin\/\*\n[\s\S]*?Content-Security-Policy: (.*)$/m)[1];
  assert.match(adminCsp, /connect-src 'self' https:\/\/api\.github\.com;/);
  assert.doesNotMatch(adminCsp, /cloudflareinsights/);
  // CSP has no 'unsafe-inline' for scripts: the page may only carry JSON-LD inline.
  const inline = [...res.page('index.html').matchAll(/<script(?![^>]*\bsrc=)([^>]*)>/g)].map(m => m[1].trim());
  assert.deepEqual(inline, ['type="application/ld+json"']);
});

// ---------- Editor ↔ content ----------

// Every value in content/*.json must be editable in /admin, and every editor field must exist in
// the content: otherwise an edit would be lost or a text would be stuck.
test('editor schema covers exactly the content keys', () => {
  const keysOf = (value, prefix = '') => {
    if (Array.isArray(value)) return value.flatMap(v => keysOf(v, `${prefix}[]`));
    if (value && typeof value === 'object') return Object.entries(value).flatMap(([k, v]) => keysOf(v, prefix ? `${prefix}.${k}` : k));
    return [prefix];
  };
  const fieldKeys = (fields, prefix) => fields.flatMap(f => {
    const p = prefix ? `${prefix}.${f.name}` : f.name;
    if (f.widget === 'object') return fieldKeys(f.fields, p);
    if (f.widget === 'list') return f.fields ? fieldKeys(f.fields, `${p}[]`) : [`${p}[]`];
    return [p];
  });
  for (const page of PAGES) {
    const content = JSON.parse(readFileSync(join(ROOT, page.path), 'utf8'));
    const inContent = new Set(keysOf(content));
    const inSchema = new Set(page.sections.flatMap(s => fieldKeys(s.fields, s.key ?? '')));
    assert.deepEqual([...inContent].filter(k => !inSchema.has(k)), [], `${page.path}: not editable`);
    assert.deepEqual([...inSchema].filter(k => !inContent.has(k)), [], `${page.path}: editor fields without content`);
  }
});

test('favicons are square icons, never the wide logo', () => {
  const res = build();
  assert.equal(res.status, 0, res.stderr);
  for (const page of ['index.html', '404.html', 'admin/index.html']) {
    const html = res.page(page);
    assert.match(html, /<link rel="icon" href="\/favicon\.ico" sizes="48x48">/, page);
    assert.match(html, /<link rel="icon" href="\/assets\/favicon-32\.png" type="image\/png" sizes="32x32">/, page);
    assert.match(html, /<link rel="apple-touch-icon" href="\/assets\/apple-touch-icon\.png">/, page);
    assert.doesNotMatch(html, /rel="icon" href="\/assets\/logo\.png"/, page);
  }
});
