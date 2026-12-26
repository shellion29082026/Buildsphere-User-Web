import { useEffect, useState } from 'react';
import { api, blob, can, pathOf, refresh, session, useGet } from '@buildsphere/data';
import { day } from './format';
import { Btn, Icon, Pane, toast } from './kit';

export type FileInfo = { id: string; name: string; mime: string; size: number; createdAt: string };
export const useFiles = (e: string, id: string | undefined) =>
  useGet<{ data: FileInfo[] }>(id ? `${pathOf(e)}/${id}/files` : undefined);
const kinds = '.pdf,.png,.jpg,.jpeg,.webp,.csv,.xlsx,.docx';
const size = (n: number) => (n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);
/** Phone pictures are often larger than the 4 MB limit, so they are made smaller before they are sent. */
async function fit(f: File): Promise<Blob> {
  if (!/^image\/(jpeg|png|webp)$/.test(f.type) || f.size < 3_500_000) return f;
  const pic = await createImageBitmap(f);
  const k = Math.min(1, 2400 / Math.max(pic.width, pic.height));
  const c = document.createElement('canvas');
  c.width = pic.width * k;
  c.height = pic.height * k;
  c.getContext('2d')!.drawImage(pic, 0, 0, c.width, c.height);
  return new Promise((ok, no) =>
    c.toBlob((b) => (b ? ok(b) : no(new Error('This picture could not be read'))), 'image/jpeg', 0.85),
  );
}
export async function upload(e: string, id: string, list: Iterable<File>) {
  let n = 0;
  for (const f of list) {
    const b = await fit(f);
    if (b.size > 4 * 1024 * 1024) throw new Error(`${f.name} is larger than 4 MB`);
    await api('POST', `${pathOf(e)}/${id}/files?name=${encodeURIComponent(f.name)}`, b);
    n++;
  }
  refresh();
  if (n) toast(n === 1 ? 'File added' : `${n} files added`);
}
export const Upload = ({
  label = 'Add file',
  onPick,
  accept = kinds,
  multiple = true,
}: {
  label?: string;
  onPick: (f: File[]) => unknown;
  accept?: string;
  multiple?: boolean;
}) => {
  const [busy, set] = useState(false);
  return (
    <label className="btn" aria-busy={busy || undefined}>
      <Icon name="upload" />
      {busy ? 'Sending' : label}
      <input
        type="file"
        hidden
        multiple={multiple}
        accept={accept}
        disabled={busy}
        onChange={async (ev) => {
          const l = [...(ev.target.files ?? [])];
          ev.target.value = '';
          if (!l.length) return;
          set(true);
          try {
            await onPick(l);
          } catch (x) {
            toast((x as Error).message, true);
          }
          set(false);
        }}
      />
    </label>
  );
};
async function save(path: string, name: string) {
  const url = URL.createObjectURL(await blob(path));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
export function useBlobUrl(path: string | undefined) {
  const [r, set] = useState<{ path?: string; url?: string; error?: string }>({});
  useEffect(() => {
    if (!path) return;
    let url = '',
      on = true;
    blob(path).then(
      (b) => {
        if (on) set({ path, url: (url = URL.createObjectURL(b)) });
      },
      (x: Error) => on && set({ path, error: x.message }),
    );
    return () => {
      on = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [path]);
  return r.path === path ? r : {};
}
export function Picture({ path, alt }: { path: string; alt: string }) {
  const { url, error } = useBlobUrl(path);
  return url ? (
    <img src={url} alt={alt} style={{ display: 'block', width: '100%', aspectRatio: '8 / 5', objectFit: 'cover' }} />
  ) : (
    <div
      className="row muted small"
      style={{ aspectRatio: '8 / 5', justifyContent: 'center', background: 'var(--steel)' }}
    >
      {error ?? 'Loading'}
    </div>
  );
}
/** Shows a PDF or picture on the page. */
export function Preview({ e, id, f, zoom = 100 }: { e: string; id: string; f: FileInfo; zoom?: number }) {
  const { url, error } = useBlobUrl(`${pathOf(e)}/${id}/files/${f.id}`);
  if (!url) return <p className="muted">{error ?? 'Loading'}</p>;
  if (f.mime === 'application/pdf')
    return <iframe title={f.name} src={url} style={{ width: '100%', height: 640, border: 0 }} />;
  if (f.mime.startsWith('image/'))
    return (
      <div style={{ overflow: 'auto', maxHeight: 640 }}>
        <img src={url} alt={f.name} style={{ width: `${zoom}%`, display: 'block' }} />
      </div>
    );
  return <p className="muted">This type of file cannot be shown here. Download it instead.</p>;
}
export function Files({ e, id, title = 'Files' }: { e: string; id: string; title?: string }) {
  const { data, error } = useFiles(e, id);
  const mayAdd = can(e, 'edit') || can(e, 'create') || (e === 'verifications' && session().me?.portal === 'supplier');
  return (
    <Pane title={title} actions={mayAdd && <Upload onPick={(l) => upload(e, id, l)} />}>
      {error ? (
        <p className="muted">{error}</p>
      ) : !data ? (
        <p className="muted">Loading</p>
      ) : data.data.length ? (
        data.data.map((f) => (
          <div key={f.id} className="kv">
            <span style={{ overflowWrap: 'anywhere' }}>
              {f.name}
              <br />
              <span className="small muted">
                {size(f.size)}, {day(f.createdAt)}
              </span>
            </span>
            <Btn
              icon="download"
              aria-label={`Download ${f.name}`}
              onClick={() => save(`${pathOf(e)}/${id}/files/${f.id}`, f.name)}
            />
          </div>
        ))
      ) : (
        <p className="muted">No files yet.</p>
      )}
    </Pane>
  );
}
