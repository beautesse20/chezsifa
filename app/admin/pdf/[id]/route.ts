import { createElement } from 'react';
import { renderToBuffer } from '@react-pdf/renderer';
import { currentAdmin } from '@/lib/auth';
import { getStore } from '@/lib/store';
import { DocPdf } from '@/lib/pdf/DocPdf';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await currentAdmin())) return new Response('Non autorisé', { status: 401 });
  const { id } = await params;
  const store = getStore();
  const [d, settings] = await Promise.all([store.getDoc(id), store.getSettings()]);
  if (!d) return new Response('Document introuvable', { status: 404 });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const buf = await renderToBuffer(createElement(DocPdf, { d, settings }) as any);
  const name = `CHEZ SIFA ${d.number}${d.client_name ? ' - ' + d.client_name : ''}.pdf`.replace(/[^\w .-]/g, '');
  const dl = new URL(req.url).searchParams.has('download');
  return new Response(new Uint8Array(buf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `${dl ? 'attachment' : 'inline'}; filename="${name}"`,
      'Cache-Control': 'no-store'
    }
  });
}
