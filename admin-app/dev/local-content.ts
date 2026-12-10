// Dev-only backend: lets `npm run dev:admin` read and write content/*.json on disk
// instead of GitHub. `apply: 'serve'` keeps it out of `vite build` entirely.
import type { Plugin } from 'vite';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { isUploadPath } from '../src/lib/upload.ts';

const FILES = new Set(['content/site.json', 'content/index.json']);
const hash = (text: string) => createHash('sha1').update(text).digest('hex');

export function localContent({ contentDir, repoDir }: { contentDir: string; repoDir: string }): Plugin {
  return {
    name: 'ecu-landing-local-content',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/admin/config.json', (_req, res) => {
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ authBaseUrl: null, local: true }));
      });
      // Uploads land in the working copy's assets/uploads, like a commit would put them.
      server.middlewares.use('/admin/__local/upload', (req, res) => {
        const path = new URL(req.url ?? '', 'http://local').searchParams.get('path') ?? '';
        const send = (status: number, body: unknown) => {
          res.statusCode = status;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(body));
        };
        if (req.method !== 'PUT') return send(405, { message: 'Método no permitido' });
        if (!isUploadPath(path)) return send(400, { message: 'Ruta de imagen no permitida' });
        let raw = '';
        req.on('data', chunk => { raw += chunk; });
        req.on('end', () => {
          try {
            const { base64 } = JSON.parse(raw) as { base64: string };
            const file = join(repoDir, path);
            mkdirSync(dirname(file), { recursive: true });
            writeFileSync(file, Buffer.from(base64, 'base64'));
            send(201, { path });
          } catch {
            send(400, { message: 'Imagen inválida' });
          }
        });
      });
      server.middlewares.use('/admin/__local/content', (req, res) => {
        const url = new URL(req.url ?? '', 'http://local');
        const path = url.searchParams.get('path') ?? '';
        const send = (status: number, body: unknown) => {
          res.statusCode = status;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(body));
        };
        if (!FILES.has(path)) return send(404, { message: 'Archivo no permitido' });
        const file = join(contentDir, path.slice('content/'.length));
        const current = readFileSync(file, 'utf8');
        if (req.method === 'GET') return send(200, { text: current, sha: hash(current) });
        if (req.method !== 'PUT') return send(405, { message: 'Método no permitido' });
        let raw = '';
        req.on('data', chunk => { raw += chunk; });
        req.on('end', () => {
          try {
            const { text, sha } = JSON.parse(raw) as { text: string; sha: string };
            if (sha !== hash(current)) return send(409, { message: 'El archivo cambió en disco' });
            JSON.parse(text);
            writeFileSync(file, text);
            send(200, { sha: hash(text) });
          } catch {
            send(400, { message: 'Contenido inválido' });
          }
        });
      });
    }
  };
}
