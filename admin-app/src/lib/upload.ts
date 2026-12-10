// Image uploads from the editor: file checks, the repo path an upload is
// committed to, and in-browser downsizing so phone photos stay light.

export const UPLOAD_DIR = 'assets/uploads';
export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
/** Longest side, in pixels, of an image after downsizing. */
export const MAX_SIDE = 1600;

const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

/** Error message for a file the editor cannot upload, or null when it is fine. */
export function checkImage(file: { type: string; size: number }): string | null {
  if (!EXT[file.type]) return 'La imagen debe ser JPG, PNG o WebP.';
  if (file.size > MAX_UPLOAD_BYTES) return 'La imagen pesa más de 15 MB. Elige una más liviana.';
  return null;
}

const pad = (n: number) => String(n).padStart(2, '0');
const stamp = (d: Date) =>
  `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}-${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}`;

/**
 * Repo path for an upload: assets/uploads/<slug>-<UTC timestamp>.<ext>.
 * The whole name is slugged, so folders like ../ can never survive into the path.
 */
export function uploadPath(fileName: string, type: string, at: Date = new Date()): string {
  const slug = fileName
    .replace(/\.[^./\\]*$/, '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '')
    .slice(0, 40)
    .replace(/-+$/, '');
  return `${UPLOAD_DIR}/${slug || 'imagen'}-${stamp(at)}.${EXT[type] ?? 'jpg'}`;
}

export function isUploadPath(path: string): boolean {
  return new RegExp(`^${UPLOAD_DIR}/[a-z0-9-]+\\.(jpg|png|webp)$`).test(path);
}

/**
 * Browser only: shrinks the image to MAX_SIDE and re-encodes it (PNG stays PNG to
 * keep transparency, everything else becomes JPEG). Returns the bytes as base64.
 */
export async function prepareImage(file: File): Promise<{ base64: string; type: string; preview: string }> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('El navegador no pudo procesar la imagen.');
  const type = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
  if (type === 'image/jpeg') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, type, 0.85));
  if (!blob) throw new Error('El navegador no pudo procesar la imagen.');
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { base64: btoa(binary), type, preview: URL.createObjectURL(blob) };
}
