import type { BizDoc, DocItem, DocKind, Lang } from './types';
import { round2 } from './format';

export const DOC_STATUS: Record<BizDoc['status'], string> = { draft: 'Brouillon', sent: 'Envoyé', accepted: 'Accepté', paid: 'Payé', cancelled: 'Annulé' };

export const lineTotal = (it: DocItem) => round2((Number(it.qty) || 0) * (Number(it.price) || 0));
export function docTotals(d: Pick<BizDoc, 'items' | 'discount' | 'deposit' | 'paid'>) {
  const subtotal = round2(d.items.reduce((s, it) => s + lineTotal(it), 0));
  const discount = Math.min(round2(Number(d.discount) || 0), subtotal);
  const total = round2(subtotal - discount);
  const deposit = Math.min(round2(Number(d.deposit) || 0), total);
  const paid = Math.min(round2(Number(d.paid) || 0), total);
  return { subtotal, discount, total, deposit, paid, balance: round2(total - paid), afterDeposit: round2(total - deposit) };
}

export function defaultTerms(kind: DocKind, lang: Lang) {
  if (lang === 'fr') return kind === 'quote'
    ? 'Préparé frais pour la date de l\'événement.\nRamassage par le client : aucune livraison incluse.\nCommande finale à confirmer avant la préparation.\nUn acompte confirme la réservation ; le solde est dû au plus tard au ramassage.'
    : 'Merci de régler le solde par virement Interac en indiquant le numéro de facture.';
  return kind === 'quote'
    ? 'Prepared fresh for the scheduled event.\nPickup by the client: no delivery included.\nFinal order to be confirmed before preparation.\nA deposit confirms the booking; the balance is due at or before pickup.'
    : 'Please pay the balance by Interac e-Transfer, quoting the invoice number in the message.';
}

export function blankDoc(kind: DocKind, lang: Lang = 'en'): Omit<BizDoc, 'id' | 'number' | 'created_at' | 'updated_at'> {
  return {
    kind, status: 'draft', lang,
    title: kind === 'quote' ? (lang === 'fr' ? 'Proposition traiteur' : 'Catering Proposal') : (lang === 'fr' ? 'Facture' : 'Invoice'),
    issue_date: new Date().toISOString().slice(0, 10),
    client_name: '', client_company: '', client_email: '', client_phone: '',
    event_date: '', occasion: '', guests: null, service: lang === 'fr' ? 'Ramassage par le client' : 'Pickup by the client',
    items: [], discount: 0, deposit: 0, paid: 0, notes: '', terms: defaultTerms(kind, lang), source: null
  };
}

/** Nettoie un document reçu de l'éditeur (jamais de confiance aveugle). */
export function sanitizeDoc(raw: Record<string, unknown>): Omit<BizDoc, 'id' | 'number' | 'created_at' | 'updated_at' | 'kind' | 'source'> {
  const str = (k: string, max = 300) => String(raw[k] ?? '').slice(0, max);
  const num = (v: unknown) => { const x = Number(v); return Number.isFinite(x) && x >= 0 ? round2(x) : 0; };
  const items = (Array.isArray(raw.items) ? raw.items : []).slice(0, 80).map((it) => {
    const o = (it || {}) as Record<string, unknown>;
    return { name: String(o.name ?? '').slice(0, 160), desc: String(o.desc ?? '').slice(0, 600), qty: num(o.qty), unit: String(o.unit ?? '').slice(0, 40), price: num(o.price) };
  }).filter((it) => it.name.trim() || it.price > 0);
  const st = str('status', 20);
  const g = Number(raw.guests);
  return {
    status: (['draft', 'sent', 'accepted', 'paid', 'cancelled'].includes(st) ? st : 'draft') as BizDoc['status'],
    lang: raw.lang === 'fr' ? 'fr' : 'en',
    title: str('title', 120), issue_date: /^\d{4}-\d{2}-\d{2}$/.test(str('issue_date')) ? str('issue_date') : new Date().toISOString().slice(0, 10),
    client_name: str('client_name', 120), client_company: str('client_company', 120), client_email: str('client_email', 160), client_phone: str('client_phone', 40),
    event_date: /^\d{4}-\d{2}-\d{2}$/.test(str('event_date')) ? str('event_date') : '', occasion: str('occasion', 120),
    guests: Number.isFinite(g) && g > 0 ? Math.round(g) : null, service: str('service', 160),
    items, discount: num(raw.discount), deposit: num(raw.deposit), paid: num(raw.paid),
    notes: str('notes', 2000), terms: str('terms', 3000),
    budget: num(raw.budget), bites_per_guest: Math.min(30, Math.max(1, Math.round(num(raw.bites_per_guest)) || 7))
  };
}

export const docPrefix = (kind: DocKind, year = new Date().getFullYear()) => `${kind === 'quote' ? 'Q' : 'INV'}-${year}-`;
