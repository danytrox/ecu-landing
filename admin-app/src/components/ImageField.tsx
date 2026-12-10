// Image field: preview, upload button and the image path.
import { createContext, useContext, useRef, useState } from 'react';
import { ImageOff, Loader2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import type { Field } from '@/lib/schema';
import { checkImage, prepareImage, uploadPath } from '@/lib/upload';

/** Commits an image (base64) at a repo path; provided by the active backend. */
export type UploadFn = (path: string, base64: string) => Promise<void>;
export const UploadContext = createContext<UploadFn | null>(null);

// Uploads are not on the live site until the next deploy: preview them from memory.
const previews = new Map<string, string>();

interface Props {
  field: Field;
  value: unknown;
  onChange: (value: unknown) => void;
  id: string;
}

export function ImageField({ field, value, onChange, id }: Props) {
  const upload = useContext(UploadContext);
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [broken, setBroken] = useState('');
  const path = typeof value === 'string' ? value : '';
  const src = previews.get(path) ?? (path.startsWith('/assets/') ? path : '');

  const pick = async (file: File | undefined) => {
    if (!file || !upload) return;
    const problem = checkImage(file);
    if (problem) return setError(problem);
    setError('');
    setBusy(true);
    try {
      const image = await prepareImage(file);
      const repoPath = uploadPath(file.name, image.type);
      await upload(repoPath, image.base64);
      previews.set(`/${repoPath}`, image.preview);
      onChange(`/${repoPath}`);
      toast.success('Imagen subida. Publica los cambios para que aparezca en el sitio.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo subir la imagen.');
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };

  return (
    <div className="grid gap-2">
      <Label htmlFor={id} className="text-[0.95rem] font-semibold">{field.label}</Label>
      <div className="flex flex-wrap items-center gap-4">
        <div className="grid h-24 w-36 shrink-0 place-items-center overflow-hidden rounded-md border border-input bg-muted">
          {src && broken !== src ? (
            <img src={src} alt="" className="size-full object-cover" onError={() => setBroken(src)} />
          ) : (
            <ImageOff className="size-6 text-muted-foreground" aria-label="Sin vista previa" />
          )}
        </div>
        <div className="grid min-w-0 flex-1 gap-2">
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={e => pick(e.target.files?.[0])}
          />
          <Button type="button" variant="outline" className="w-fit" disabled={busy || !upload} onClick={() => input.current?.click()}>
            {busy ? <Loader2 className="animate-spin" /> : <Upload />}
            {busy ? 'Subiendo…' : 'Subir imagen'}
          </Button>
          <Input
            id={id}
            value={path}
            onChange={e => { setError(''); onChange(e.target.value); }}
            className="bg-background/60 font-mono text-sm"
            aria-describedby={`${id}-hint`}
          />
        </div>
      </div>
      {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
      {field.hint && <p id={`${id}-hint`} className="text-sm leading-snug text-muted-foreground">{field.hint}</p>}
    </div>
  );
}
