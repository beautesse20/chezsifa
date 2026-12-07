'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { currentAdmin, signIn, signOut } from '@/lib/auth';
import { getStore } from '@/lib/store';
import { isoDateRe, timeRe } from '@/lib/dates';
import { round2 } from '@/lib/format';
import { blankDoc, defaultTerms, sanitizeDoc } from '@/lib/docs';
import { ORDER_STATUSES, type CateringRequest, type OrderStatus, type Promo } from '@/lib/types';

async function guard() {
  const who = await currentAdmin();
  if (!who) redirect('/admin/login');
  return who;
}
const s = (f: FormData, k: string, max = 200) => String(f.get(k) ?? '').trim().slice(0, max);
const n = (f: FormData, k: string) => { const v = s(f, k).replace(',', '.').replace(/[^\d.]/g, ''); return v === '' ? null : Number(v); };

export async function loginAction(_: unknown, f: FormData) {
  const err = await signIn(s(f, 'email', 120), String(f.get('password') || ''));
  if (err) return { error: err };
  redirect('/admin');
}

export async function logoutAction() {
  await signOut();
  redirect('/admin/login');
}

export async function setOrderStatus(id: string, status: OrderStatus) {
  await guard();
  if (!ORDER_STATUSES.includes(status)) return;
  await getStore().updateOrderStatus(id, status);
  revalidatePath('/admin', 'layout');
}

export async function phoneOrderAction(_: unknown, f: FormData) {
  await guard();
  const name = s(f, 'name', 80), phone = s(f, 'phone', 30), date = s(f, 'date', 10), time = s(f, 'time', 5), what = s(f, 'what', 1500);
  const total = n(f, 'total') ?? 0;
  if (name.length < 2 || phone.replace(/\D/g, '').length < 10 || !isoDateRe.test(date) || !what) return { error: 'Nom, téléphone, date et contenu sont obligatoires.' };
  if (time && !timeRe.test(time)) return { error: 'Heure invalide.' };
  const { number } = await getStore().createOrder({
    source: 'telephone', status: 'confirmee', customer_name: name, phone, email: null, notes: what,
    kind: 'single', pickup_date: date, pickup_time: time || null, weekly_mode: null, repeat_weekly: false,
    lines: [], subtotal: round2(total), discount: 0, promo_code: null, total: round2(total), lang: 'fr'
  });
  revalidatePath('/admin', 'layout');
  return { ok: `Commande téléphone n° ${number} enregistrée.` };
}

export async function updateProductAction(f: FormData) {
  await guard();
  const id = s(f, 'id', 40);
  const r = n(f, 'r'); const l = n(f, 'l');
  const patch: Record<string, unknown> = { active: f.get('active') === 'on', featured: f.get('featured') === 'on' };
  if (r !== null && r > 0) patch.r = round2(r);
  if (f.has('l')) patch.l = l !== null && l > 0 ? round2(l) : null;
  if (f.has('dfr')) patch.dfr = s(f, 'dfr', 300) || null;
  await getStore().updateProduct(id, patch);
  revalidatePath('/', 'layout');
}

export async function uploadPhotoAction(f: FormData): Promise<{ ok?: true; url?: string; error?: string }> {
  await guard();
  const id = s(f, 'id', 40);
  const file = f.get('photo');
  if (!id || !(file instanceof File) || file.size === 0) return { error: 'Aucune photo reçue.' };
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return { error: 'Format non accepté : utilisez une photo JPG, PNG ou WebP.' };
  if (file.size > 4 * 1024 * 1024) return { error: 'Photo trop lourde (4 Mo maximum).' };
  try {
    const url = await getStore().uploadPhoto(id, file);
    revalidatePath('/', 'layout');
    return { ok: true, url };
  } catch (e) {
    return { error: 'Envoi impossible : ' + (e instanceof Error ? e.message : 'erreur inconnue') };
  }
}

export async function removePhotoAction(f: FormData) {
  await guard();
  await getStore().updateProduct(s(f, 'id', 40), { photo: null });
  revalidatePath('/', 'layout');
}

export async function savePromoAction(_: unknown, f: FormData) {
  await guard();
  const code = s(f, 'code', 30).toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  const type = s(f, 'type') === 'fixed' ? 'fixed' : 'percent';
  const value = n(f, 'value');
  const scope = (['all', 'weekly', 'category', 'first'].includes(s(f, 'scope')) ? s(f, 'scope') : 'all') as Promo['scope'];
  if (code.length < 3) return { error: 'Le code doit faire au moins 3 caractères (lettres et chiffres).' };
  if (!value || value <= 0 || (type === 'percent' && value > 100)) return { error: 'Valeur invalide.' };
  const starts = s(f, 'starts_on', 10), ends = s(f, 'ends_on', 10);
  const existing = await getStore().getPromo(code);
  await getStore().upsertPromo({
    code, type, value, scope, category: scope === 'category' ? s(f, 'category', 40) || null : null,
    min_total: n(f, 'min_total'), max_uses: n(f, 'max_uses'), uses: existing?.uses ?? 0,
    starts_on: isoDateRe.test(starts) ? starts : null, ends_on: isoDateRe.test(ends) ? ends : null, active: true
  });
  revalidatePath('/admin/promos');
  return { ok: `Code ${code} enregistré.` };
}

export async function togglePromoAction(f: FormData) {
  await guard();
  const p = await getStore().getPromo(s(f, 'code', 30));
  if (p) await getStore().upsertPromo({ ...p, active: !p.active });
  revalidatePath('/admin/promos');
}

export async function deletePromoAction(f: FormData) {
  await guard();
  await getStore().deletePromo(s(f, 'code', 30));
  revalidatePath('/admin/promos');
}

export async function setCateringStatus(id: string, status: CateringRequest['status']) {
  await guard();
  await getStore().updateCateringStatus(id, status);
  revalidatePath('/admin', 'layout');
}

export async function saveSettingsAction(_: unknown, f: FormData) {
  await guard();
  const h = n(f, 'min_hours');
  if (!h || h < 0 || h > 336) return { error: 'Délai invalide.' };
  await getStore().updateSettings({
    min_hours: Math.round(h), interac_email: s(f, 'interac_email', 120), phone: s(f, 'phone', 30),
    banner_fr: s(f, 'banner_fr', 200), banner_en: s(f, 'banner_en', 200)
  });
  revalidatePath('/', 'layout');
  return { ok: 'Réglages enregistrés.' };
}

/* ===== Devis & factures ===== */
const docErr = (e: unknown) => {
  const m = e instanceof Error ? e.message : String(e);
  return /documents/i.test(m) && /(does not exist|schema cache|relation)/i.test(m)
    ? 'La table « documents » n\'existe pas encore dans Supabase : exécutez le fichier supabase/mise-a-jour-devis-factures.sql (voir la page Devis & factures).'
    : m;
};

export async function newDocAction(f: FormData) {
  await guard();
  const kind = s(f, 'kind', 10) === 'invoice' ? 'invoice' : 'quote';
  const lang = s(f, 'lang', 2) === 'fr' ? 'fr' : 'en';
  const from = s(f, 'from', 60);
  const store = getStore();
  const d = blankDoc(kind, lang);
  if (from) {
    const r = await store.getCatering(from);
    if (r) {
      d.client_name = r.name; d.client_phone = r.phone; d.client_email = r.email || '';
      d.event_date = r.event_date || ''; d.guests = r.guests || null; d.occasion = r.event_type;
      const cat = await store.getCatalog({ includeInactive: true });
      const picked = /Plats choisis : (.+)/.exec(r.details || '')?.[1]?.split(', ') || [];
      d.items = picked.map((nm) => {
        const p = cat.products.find((x) => x.fr === nm);
        return { name: p ? (lang === 'fr' ? p.fr : p.en) : nm, desc: '', qty: 1, unit: '', price: p ? p.r : 0 };
      });
      const custom = /Plats sur demande : (.+)/.exec(r.details || '')?.[1];
      if (custom) d.items.push({ name: custom.slice(0, 160), desc: lang === 'fr' ? 'Sur demande' : 'On request', qty: 1, unit: '', price: 0 });
      d.source = 'catering:' + r.id;
    }
  }
  let id: string;
  try { id = (await store.createDoc(d)).id; } catch (e) { redirect('/admin/documents?err=' + encodeURIComponent(docErr(e))); }
  revalidatePath('/admin/documents');
  redirect('/admin/documents/' + id!);
}

export async function saveDocAction(id: string, raw: Record<string, unknown>): Promise<{ ok?: true; error?: string }> {
  await guard();
  try {
    await getStore().updateDoc(id, sanitizeDoc(raw));
    revalidatePath('/admin/documents');
    return { ok: true };
  } catch (e) { return { error: docErr(e) }; }
}

export async function convertDocAction(f: FormData) {
  await guard();
  const store = getStore();
  const src = await store.getDoc(s(f, 'id', 60));
  if (!src) redirect('/admin/documents');
  const { id, number, created_at, updated_at, ...rest } = src!;
  void created_at; void updated_at;
  const target = s(f, 'to', 10) === 'quote' ? 'quote' : 'invoice';
  const copy = { ...rest, kind: target as 'quote' | 'invoice', status: 'draft' as const, issue_date: new Date().toISOString().slice(0, 10), source: number,
    title: target === 'invoice' && src!.kind === 'quote'
      ? (/proposal|proposition/i.test(src!.title) ? src!.title.replace(/proposal/i, 'Invoice').replace(/proposition/i, 'Facture') : (src!.lang === 'fr' ? 'Facture' : 'Invoice'))
      : src!.title,
    terms: target === src!.kind ? src!.terms : defaultTerms(target, src!.lang) };
  void id;
  let nid: string;
  try { nid = (await store.createDoc(copy)).id; } catch (e) { redirect('/admin/documents?err=' + encodeURIComponent(docErr(e))); }
  revalidatePath('/admin/documents');
  redirect('/admin/documents/' + nid!);
}

export async function deleteDocAction(f: FormData) {
  await guard();
  await getStore().deleteDoc(s(f, 'id', 60));
  revalidatePath('/admin/documents');
  redirect('/admin/documents');
}
