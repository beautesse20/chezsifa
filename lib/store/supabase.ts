import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import menu from '@/data/menu.json';
import type { BizDoc, Catalog, Category, CateringRequest, Order, Product, Promo, Settings } from '../types';
import { docPrefix, docTotals } from '../docs';
import { normalizePhone, type Store } from './types';

let client: SupabaseClient | null = null;
function db() {
  if (!client) {
    client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!.trim().replace(/\/+$/, '').replace(/\/rest\/v1$/, ''), process.env.SUPABASE_SERVICE_ROLE_KEY!.trim(), {
      auth: { persistSession: false, autoRefreshToken: false }
    });
  }
  return client;
}

function check<T>(r: { data: T; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data;
}

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

function toProduct(row: Record<string, unknown>): Product {
  return {
    id: row.id as string, cat: row.cat as string, fr: row.fr as string, en: row.en as string,
    dfr: (row.dfr as string) || undefined, den: (row.den as string) || undefined,
    sizes: row.sizes as Product['sizes'], r: Number(row.r), l: num(row.l),
    lfr: (row.lfr as string) || undefined, len: (row.len as string) || undefined,
    side: !!row.side, opts: (row.opts as Product['opts']) || undefined,
    featured: !!row.featured, active: row.active !== false, photo: (row.photo as string) || null, sort: Number(row.sort || 0)
  };
}

function toPromo(row: Record<string, unknown>): Promo {
  return {
    code: row.code as string, type: row.type as Promo['type'], value: Number(row.value), scope: row.scope as Promo['scope'],
    category: (row.category as string) || null, min_total: num(row.min_total), max_uses: num(row.max_uses),
    uses: Number(row.uses || 0), starts_on: (row.starts_on as string) || null, ends_on: (row.ends_on as string) || null,
    active: !!row.active, created_at: row.created_at as string
  };
}

function toOrder(row: Record<string, unknown>): Order {
  return { ...(row as unknown as Order), subtotal: Number(row.subtotal), discount: Number(row.discount), total: Number(row.total) };
}

export const supabaseStore: Store = {
  mode: 'supabase',
  async getCatalog(opts) {
    const [cats, prods] = await Promise.all([
      db().from('categories').select('*').order('sort'),
      (opts?.includeInactive ? db().from('products').select('*') : db().from('products').select('*').eq('active', true)).order('sort')
    ]);
    return {
      categories: check(cats) as Category[],
      products: (check(prods) as Record<string, unknown>[]).map(toProduct),
      includedSides: menu.includedSides
    } as Catalog;
  },
  async updateProduct(id, patch) { check(await db().from('products').update(patch).eq('id', id)); },
  async uploadPhoto(productId, file) {
    const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
    const path = `${productId}-${Date.now()}.${ext}`;
    const body = Buffer.from(await file.arrayBuffer());
    const send = () => db().storage.from('photos').upload(path, body, { contentType: file.type || 'image/jpeg', upsert: true, cacheControl: '31536000' });
    let up = await send();
    if (up.error && /bucket not found|not found/i.test(up.error.message)) {
      // Le dossier de stockage n'existe pas encore : on le crée (lecture publique) puis on réessaie.
      const mk = await db().storage.createBucket('photos', { public: true, fileSizeLimit: 5 * 1024 * 1024 });
      if (mk.error && !/already exists/i.test(mk.error.message)) throw new Error(mk.error.message);
      up = await send();
    }
    if (up.error) throw new Error(up.error.message);
    const url = db().storage.from('photos').getPublicUrl(path).data.publicUrl;
    await this.updateProduct(productId, { photo: url });
    return url;
  },
  async getSettings() {
    const row = check(await db().from('settings').select('*').eq('id', 1).maybeSingle()) as Record<string, unknown> | null;
    return {
      min_hours: Number(row?.min_hours ?? 48), interac_email: (row?.interac_email as string) || 'chezsifa@gmail.com',
      phone: (row?.phone as string) || '778-723-7919', banner_fr: (row?.banner_fr as string) || '', banner_en: (row?.banner_en as string) || ''
    } as Settings;
  },
  async updateSettings(patch) { check(await db().from('settings').upsert({ id: 1, ...patch })); },
  async listPromos() { return (check(await db().from('promos').select('*').order('created_at', { ascending: false })) as Record<string, unknown>[]).map(toPromo); },
  async getPromo(code) {
    const row = check(await db().from('promos').select('*').eq('code', code.toUpperCase()).maybeSingle()) as Record<string, unknown> | null;
    return row ? toPromo(row) : null;
  },
  async upsertPromo(p) {
    const { created_at, ...rest } = p;
    void created_at;
    check(await db().from('promos').upsert(rest));
  },
  async deletePromo(code) { check(await db().from('promos').delete().eq('code', code)); },
  async incrementPromo(code) { check(await db().rpc('increment_promo', { p_code: code })); },
  async createOrder(o) {
    const row = check(await db().from('orders').insert({ ...o, phone_norm: normalizePhone(o.phone) }).select('number, token').single()) as { number: number; token: string };
    return row;
  },
  async getOrderByToken(token) {
    if (!/^[0-9a-f-]{36}$/i.test(token)) return null;
    const row = check(await db().from('orders').select('*').eq('token', token).maybeSingle()) as Record<string, unknown> | null;
    return row ? toOrder(row) : null;
  },
  async listOrders(f) {
    let q = db().from('orders').select('*').order('pickup_date', { ascending: true }).order('number', { ascending: false }).limit(500);
    if (f?.from) q = q.gte('pickup_date', f.from);
    if (f?.to) q = q.lte('pickup_date', f.to);
    return (check(await q) as Record<string, unknown>[]).map(toOrder);
  },
  async updateOrderStatus(id, status) { check(await db().from('orders').update({ status }).eq('id', id)); },
  async countOrdersByPhone(phone) {
    const r = await db().from('orders').select('id', { count: 'exact', head: true }).eq('phone_norm', normalizePhone(phone)).neq('status', 'annulee');
    if (r.error) throw new Error(r.error.message);
    return r.count || 0;
  },
  async createCatering(r) { check(await db().from('catering_requests').insert(r)); },
  async listCatering() { return check(await db().from('catering_requests').select('*').order('created_at', { ascending: false }).limit(300)) as CateringRequest[]; },
  async updateCateringStatus(id, status) { check(await db().from('catering_requests').update({ status }).eq('id', id)); },
  async getCatering(id) {
    const row = check(await db().from('catering_requests').select('*').eq('id', id).maybeSingle()) as Record<string, unknown> | null;
    return row ? (row as unknown as CateringRequest) : null;
  },
  async listDocs() {
    const rows = check(await db().from('documents').select('*').order('created_at', { ascending: false }).limit(500)) as Record<string, unknown>[];
    return rows.map(toDoc);
  },
  async getDoc(id) {
    const row = check(await db().from('documents').select('*').eq('id', id).maybeSingle()) as Record<string, unknown> | null;
    return row ? toDoc(row) : null;
  },
  async createDoc(d) {
    const prefix = docPrefix(d.kind);
    for (let attempt = 0; attempt < 5; attempt++) {
      const last = check(await db().from('documents').select('number').like('number', prefix + '%').order('number', { ascending: false }).limit(1)) as { number: string }[];
      const n = (last[0] ? Number(last[0].number.slice(prefix.length)) || 0 : 0) + 1 + attempt;
      const number = prefix + String(n).padStart(3, '0');
      const r = await db().from('documents').insert({ ...docRow(d), kind: d.kind, number, status: d.status, client_name: d.client_name }).select('*').single();
      if (!r.error) return toDoc(r.data as Record<string, unknown>);
      if (!/duplicate|unique/i.test(r.error.message)) throw new Error(r.error.message);
    }
    throw new Error('Numérotation impossible, réessayez.');
  },
  async updateDoc(id, patch) {
    const cur = await supabaseStore.getDoc(id);
    if (!cur) throw new Error('Document introuvable');
    check(await db().from('documents').update(docRow({ ...cur, ...patch })).eq('id', id));
  },
  async deleteDoc(id) { check(await db().from('documents').delete().eq('id', id)); }
};

function toDoc(row: Record<string, unknown>): BizDoc {
  const data = (row.data || {}) as Record<string, unknown>;
  return { ...(data as unknown as BizDoc), id: row.id as string, kind: row.kind as BizDoc['kind'], number: row.number as string, status: row.status as BizDoc['status'],
    client_name: (row.client_name as string) || '', created_at: row.created_at as string, updated_at: row.updated_at as string,
    items: Array.isArray(data.items) ? (data.items as BizDoc['items']) : [] };
}

function docRow(d: Partial<BizDoc>) {
  const { id, number, kind, status, client_name, created_at, updated_at, ...data } = d;
  void id; void number; void kind; void created_at; void updated_at;
  const row: Record<string, unknown> = { data, updated_at: new Date().toISOString() };
  if (status) row.status = status;
  if (client_name !== undefined) row.client_name = client_name;
  if (d.items) row.total = docTotals({ items: d.items, discount: d.discount || 0, deposit: d.deposit || 0, paid: d.paid || 0 }).total;
  return row;
}

