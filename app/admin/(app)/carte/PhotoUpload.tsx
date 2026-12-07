'use client';
import { useRef, useState, useTransition } from 'react';
import { removePhotoAction, uploadPhotoAction } from '../../actions';

/** Réduit la photo dans le navigateur (1600 px, JPEG) avant l'envoi : rapide même depuis un téléphone. */
async function shrink(file: File): Promise<File> {
  const max = 1600;
  let bmp: ImageBitmap | HTMLImageElement;
  try {
    bmp = await createImageBitmap(file);
  } catch {
    bmp = await new Promise<HTMLImageElement>((ok, ko) => {
      const img = new Image();
      img.onload = () => ok(img);
      img.onerror = () => ko(new Error('format'));
      img.src = URL.createObjectURL(file);
    });
  }
  const w = bmp.width, h = bmp.height;
  const k = Math.min(1, max / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  const blob: Blob = await new Promise((ok, ko) => c.toBlob((b) => (b ? ok(b) : ko(new Error('canvas'))), 'image/jpeg', 0.86));
  return new File([blob], 'photo.jpg', { type: 'image/jpeg' });
}

export function PhotoUpload({ id, photo }: { id: string; photo: string | null }) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(photo);
  const [msg, setMsg] = useState<{ t: 'ok' | 'err' | 'wait'; s: string } | null>(null);
  const [pending, start] = useTransition();

  async function pick(file: File | undefined) {
    if (!file) return;
    setMsg({ t: 'wait', s: 'Préparation…' });
    let small: File;
    try { small = await shrink(file); } catch {
      setMsg({ t: 'err', s: 'Format illisible. Prenez la photo en JPG (ou faites une capture d’écran) et réessayez.' });
      return;
    }
    const fd = new FormData();
    fd.set('id', id); fd.set('photo', small);
    setMsg({ t: 'wait', s: 'Envoi…' });
    start(async () => {
      const r = await uploadPhotoAction(fd);
      if (r?.ok && r.url) { setPreview(r.url); setMsg({ t: 'ok', s: 'Photo enregistrée ✓' }); }
      else setMsg({ t: 'err', s: r?.error || 'Envoi impossible.' });
      if (input.current) input.current.value = '';
    });
  }

  function remove() {
    const fd = new FormData(); fd.set('id', id);
    start(async () => { await removePhotoAction(fd); setPreview(null); setMsg(null); });
  }

  return (
    <div className="photo-up">
      <div className="photo-up-row">
        {preview ? <img src={preview} alt="" /> : <span className="photo-up-empty" aria-hidden="true">＋</span>}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}>
          <label className="photo-up-btn">
            {pending ? 'Envoi…' : preview ? 'Changer' : 'Ajouter'}
            <input ref={input} type="file" accept="image/*" className="sr-only" disabled={pending} onChange={(e) => pick(e.target.files?.[0])} />
          </label>
          {preview && !pending ? <button type="button" className="link-btn" style={{ fontSize: 12 }} onClick={remove}>Retirer</button> : null}
        </div>
      </div>
      {msg ? <div className={'photo-up-msg ' + msg.t} role="status">{msg.s}</div> : null}
    </div>
  );
}
