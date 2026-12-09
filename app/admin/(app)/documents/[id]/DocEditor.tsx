'use client';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import type { BizDoc, DocItem } from '@/lib/types';
import { DOC_STATUS, defaultTerms, docTotals, lineTotal } from '@/lib/docs';
import { money, round2 } from '@/lib/format';
import { fitBudget, isFixed, suggestByGuests } from '@/lib/budget';
import { convertDocAction, deleteDocAction, saveDocAction } from '../../../actions';

type MenuItem = { id: string; fr: string; en: string; dfr: string; den: string; size: string; price: number };
type MenuCat = { cat: string; items: MenuItem[] };

const numIn = (v: string) => { const x = Number(String(v).replace(',', '.').replace(/[^\d.]/g, '')); return Number.isFinite(x) ? x : 0; };

export function DocEditor({ initial, menu }: { initial: BizDoc; menu: MenuCat[] }) {
  const [d, setD] = useState<BizDoc>(initial);
  const [dirty, setDirty] = useState(false);
  const [msg, setMsg] = useState<{ t: 'ok' | 'err'; s: string } | null>(null);
  const [pending, start] = useTransition();
  const [pick, setPick] = useState('');
  const t = useMemo(() => docTotals(d), [d]);
  const fr = d.lang === 'fr';
  const quote = d.kind === 'quote';
  const firstRender = useRef(true);
  const [mode, setMode] = useState<'qty' | 'price'>('qty');
  const [undo, setUndo] = useState<DocItem[] | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const budget = Number(d.budget) || 0;
  const bites = Number(d.bites_per_guest) || 7;
  const gapMsg = (total: number) => {
    if (!budget) return '';
    const g = round2(budget - total);
    return g === 0 ? 'Pile dans le budget ✓' : g > 0 ? `Reste ${money(g)} sous le budget` : `Dépasse le budget de ${money(-g)}`;
  };
  const applyItems = (items: DocItem[], label: string) => {
    setUndo(d.items);
    setD((x) => ({ ...x, items }));
    const tot = round2(items.reduce((s2, it) => s2 + lineTotal(it), 0) - (Number(d.discount) || 0));
    setHint(`${label} Nouveau total : ${money(tot)}${budget ? ' · ' + gapMsg(tot) : ''}.`);
  };
  function proposeByGuests() {
    if (!d.guests) { setHint('Indiquez d\'abord le nombre d\'invités (section Client & événement).'); return; }
    if (!d.items.some((it) => !isFixed(it))) { setHint('Ajoutez d\'abord les plats souhaités.'); return; }
    applyItems(suggestByGuests(d.items, d.guests, bites), `Quantités proposées pour ${d.guests} invités.`);
  }
  function fit() {
    if (!budget) { setHint('Indiquez d\'abord le budget du client.'); return; }
    if (!d.items.some((it) => !isFixed(it) && it.qty > 0 && it.price > 0)) { setHint('Ajoutez des plats avec une quantité et un prix.'); return; }
    applyItems(fitBudget(d.items, budget, Number(d.discount) || 0, mode, !!d.guests), mode === 'qty' ? 'Quantités ajustées (prix inchangés).' : 'Prix ajustés (quantités inchangées).');
  }

  useEffect(() => { if (firstRender.current) { firstRender.current = false; return; } setDirty(true); setMsg(null); }, [d]);
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (dirty) { e.preventDefault(); } };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  const set = <K extends keyof BizDoc>(k: K, v: BizDoc[K]) => setD((x) => ({ ...x, [k]: v }));
  const setItem = (i: number, patch: Partial<DocItem>) => setD((x) => ({ ...x, items: x.items.map((it, j) => (j === i ? { ...it, ...patch } : it)) }));
  const move = (i: number, dir: -1 | 1) => setD((x) => {
    const items = [...x.items]; const j = i + dir;
    if (j < 0 || j >= items.length) return x;
    [items[i], items[j]] = [items[j], items[i]];
    return { ...x, items };
  });
  const remove = (i: number) => setD((x) => ({ ...x, items: x.items.filter((_, j) => j !== i) }));
  const addFree = () => setD((x) => ({ ...x, items: [...x.items, { name: '', desc: '', qty: 1, unit: '', price: 0 }] }));
  const addFromMenu = (id: string) => {
    const it = menu.flatMap((c) => c.items).find((m) => m.id === id);
    if (!it) return;
    const name = (fr ? it.fr : it.en) + (it.size ? ` (${it.size})` : '');
    setD((x) => ({ ...x, items: [...x.items, { name, desc: fr ? it.dfr : it.den, qty: 1, unit: '', price: it.price }] }));
    setPick('');
  };

  function save() {
    setMsg(null);
    start(async () => {
      const r = await saveDocAction(d.id, d as unknown as Record<string, unknown>);
      if (r.ok) { setDirty(false); setMsg({ t: 'ok', s: 'Enregistré ✓' }); } else setMsg({ t: 'err', s: r.error || 'Erreur' });
    });
  }
  function saveThenPdf() {
    const w = window.open('about:blank', '_blank');
    start(async () => {
      const r = await saveDocAction(d.id, d as unknown as Record<string, unknown>);
      if (r.ok) { setDirty(false); if (w) w.location.href = '/admin/pdf/' + d.id; else window.location.href = '/admin/pdf/' + d.id; }
      else { w?.close(); setMsg({ t: 'err', s: r.error || 'Erreur' }); }
    });
  }
  function switchLang(lang: 'fr' | 'en') {
    setD((x) => ({ ...x, lang, terms: x.terms === defaultTerms(x.kind, x.lang) ? defaultTerms(x.kind, lang) : x.terms }));
  }

  const L = (frs: string, ens: string) => (fr ? frs : ens);

  return (
    <div className="doc-ed">
      <div className="doc-ed-head">
        <div>
          <Link href="/admin/documents" className="muted" style={{ fontSize: 13 }}>← Devis &amp; factures</Link>
          <h1 style={{ marginTop: 4 }}>{quote ? 'Devis' : 'Facture'} {d.number}</h1>
        </div>
        <div className="doc-ed-actions">
          {msg ? <span className={'doc-msg ' + msg.t} role="status">{msg.s}</span> : dirty ? <span className="doc-msg">Modifications non enregistrées</span> : null}
          <button type="button" className="btn btn-outline btn-sm" onClick={save} disabled={pending}>{pending ? 'Enregistrement…' : 'Enregistrer'}</button>
          <button type="button" className="btn btn-primary btn-sm" onClick={saveThenPdf} disabled={pending}>Aperçu &amp; PDF</button>
        </div>
      </div>

      <div className="doc-ed-grid">
        <div className="doc-ed-main">
          <section className="box doc-sec">
            <h2>Document</h2>
            <div className="doc-row">
              <label className="field">Titre affiché<input className="input" value={d.title} onChange={(e) => set('title', e.target.value)} placeholder={L('Proposition traiteur finger food', 'Finger Food Catering Proposal')} /></label>
              <label className="field" style={{ maxWidth: 170 }}>Date du document<input type="date" className="input" value={d.issue_date} onChange={(e) => set('issue_date', e.target.value)} /></label>
            </div>
            <div className="doc-row">
              <div className="field" style={{ maxWidth: 240 }}><span className="lbl">Langue du document</span>
                <div className="seg">{(['en', 'fr'] as const).map((l) => <button key={l} type="button" className={d.lang === l ? 'on' : ''} onClick={() => switchLang(l)}>{l === 'en' ? 'English' : 'Français'}</button>)}</div>
              </div>
              <label className="field" style={{ maxWidth: 220 }}>Statut
                <select className="select" value={d.status} onChange={(e) => set('status', e.target.value as BizDoc['status'])}>
                  {Object.entries(DOC_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </label>
            </div>
          </section>

          <section className="box doc-sec">
            <h2>Client &amp; événement</h2>
            <div className="doc-row">
              <label className="field">Nom du client<input className="input" value={d.client_name} onChange={(e) => set('client_name', e.target.value)} /></label>
              <label className="field">Entreprise (facultatif)<input className="input" value={d.client_company} onChange={(e) => set('client_company', e.target.value)} /></label>
            </div>
            <div className="doc-row">
              <label className="field">Courriel<input type="email" className="input" value={d.client_email} onChange={(e) => set('client_email', e.target.value)} /></label>
              <label className="field">Téléphone<input className="input" value={d.client_phone} onChange={(e) => set('client_phone', e.target.value)} /></label>
            </div>
            <div className="doc-row">
              <label className="field">Occasion<input className="input" value={d.occasion} onChange={(e) => set('occasion', e.target.value)} placeholder={L('Réunion d\'entreprise, mariage…', 'Corporate meeting, wedding…')} /></label>
              <label className="field" style={{ maxWidth: 170 }}>Date de l&apos;événement<input type="date" className="input" value={d.event_date} onChange={(e) => set('event_date', e.target.value)} /></label>
              <label className="field" style={{ maxWidth: 120 }}>Invités<input className="input" inputMode="numeric" value={d.guests ?? ''} onChange={(e) => set('guests', e.target.value ? Math.round(numIn(e.target.value)) || null : null)} /></label>
            </div>
            <label className="field">Service<input className="input" value={d.service} onChange={(e) => set('service', e.target.value)} placeholder={L('Ramassage par le client', 'Pickup by the client')} /></label>
          </section>

          <section className="box doc-sec">
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <h2 style={{ margin: 0 }}>Plats, quantités &amp; prix</h2>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <select className="select" aria-label="Ajouter un plat de la carte" value={pick} onChange={(e) => addFromMenu(e.target.value)} style={{ width: 'auto', minHeight: 40, padding: '6px 10px', fontSize: 13.5, maxWidth: 300 }}>
                  <option value="">+ Plat de la carte…</option>
                  {menu.map((c) => (
                    <optgroup key={c.cat} label={c.cat}>
                      {c.items.map((m) => <option key={m.id} value={m.id}>{m.fr}{m.size ? ` · ${m.size}` : ''} — {money(m.price)}</option>)}
                    </optgroup>
                  ))}
                </select>
                <button type="button" className="btn btn-dark btn-sm" onClick={addFree}>+ Ligne libre</button>
              </div>
            </div>
            <p className="muted" style={{ fontSize: 12.5, margin: '8px 0 14px' }}>Changez la quantité ou le prix unitaire : le total se calcule seul. Vous pouvez aussi taper directement le total de la ligne.</p>
            {d.items.length === 0 ? <p className="muted" style={{ padding: '18px 0' }}>Aucune ligne. Ajoutez un plat de la carte ou une ligne libre (ex. « Mini croissant sandwiches »).</p> : (
              <div className="doc-items">
                {d.items.map((it, i) => (
                  <div className="doc-item" key={i}>
                    <div className="doc-item-n">{i + 1}</div>
                    <div className="doc-item-body">
                      <input className="input doc-name" value={it.name} placeholder={L('Nom du plat', 'Item name')} onChange={(e) => setItem(i, { name: e.target.value })} aria-label="Nom" />
                      <textarea className="textarea doc-desc" rows={2} value={it.desc} placeholder={L('Description (facultatif) — une ligne par détail', 'Description (optional) — one line per detail')} onChange={(e) => setItem(i, { desc: e.target.value })} aria-label="Description" />
                      <div className="doc-item-nums">
                        <label>Qté<input className="input" inputMode="decimal" value={it.qty} onChange={(e) => setItem(i, { qty: numIn(e.target.value) })} /></label>
                        <label>Unité<input className="input" value={it.unit} placeholder={L('pièces', 'pieces')} onChange={(e) => setItem(i, { unit: e.target.value })} /></label>
                        <label>Prix unitaire<input className="input" inputMode="decimal" value={it.price} onChange={(e) => setItem(i, { price: numIn(e.target.value) })} /></label>
                        <label>Total ligne<input className="input" inputMode="decimal" value={lineTotal(it)}
                          onChange={(e) => { const tot = numIn(e.target.value); setItem(i, { price: it.qty > 0 ? round2(tot / it.qty) : tot, qty: it.qty > 0 ? it.qty : 1 }); }} /></label>
                      </div>
                    </div>
                    <div className="doc-item-tools">
                      <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Monter">↑</button>
                      <button type="button" onClick={() => move(i, 1)} disabled={i === d.items.length - 1} aria-label="Descendre">↓</button>
                      <button type="button" onClick={() => remove(i)} aria-label="Supprimer" className="del">✕</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="box doc-sec">
            <h2>Notes &amp; conditions</h2>
            <label className="field">Note au client (facultatif)<textarea className="textarea" rows={3} value={d.notes} onChange={(e) => set('notes', e.target.value)} placeholder={L('Ex. : environ 7 bouchées par invité.', 'E.g. Approximately 7 bites per guest.')} /></label>
            <label className="field">Conditions (une ligne = une puce)<textarea className="textarea" rows={5} value={d.terms} onChange={(e) => set('terms', e.target.value)} /></label>
            <p className="muted" style={{ fontSize: 12.5 }}>La mention « taxes non appliquées pour le moment » et les instructions Interac sont ajoutées automatiquement au document.</p>
          </section>
        </div>

        <aside className="doc-ed-side">
          <div className="box doc-sec doc-sum">
            <h2>Montants</h2>
            <div className="sum-row"><span>Sous-total</span><strong>{money(t.subtotal)}</strong></div>
            <label className="sum-row"><span>Remise ($)</span><input className="input" inputMode="decimal" value={d.discount || ''} placeholder="0" onChange={(e) => set('discount', numIn(e.target.value))} /></label>
            <div className="sum-row total"><span>Total</span><strong>{money(t.total)}</strong></div>
            <label className="sum-row"><span>Acompte demandé ($)</span><input className="input" inputMode="decimal" value={d.deposit || ''} placeholder="0" onChange={(e) => set('deposit', numIn(e.target.value))} /></label>
            <div className="chips">
              {[0, 30, 50, 100].map((p) => <button key={p} type="button" onClick={() => set('deposit', round2((t.total * p) / 100))}>{p === 0 ? 'Aucun' : p + ' %'}</button>)}
            </div>
            {!quote || d.paid ? (
              <>
                <label className="sum-row"><span>Déjà payé ($)</span><input className="input" inputMode="decimal" value={d.paid || ''} placeholder="0" onChange={(e) => set('paid', numIn(e.target.value))} /></label>
                <div className="chips">
                  <button type="button" onClick={() => set('paid', t.deposit)}>= acompte</button>
                  <button type="button" onClick={() => set('paid', t.total)}>Tout payé</button>
                  <button type="button" onClick={() => set('paid', 0)}>Rien</button>
                </div>
                <div className="sum-row total"><span>Reste à payer</span><strong>{money(t.balance)}</strong></div>
              </>
            ) : (
              <div className="sum-row"><span>Solde au ramassage</span><strong>{money(t.afterDeposit)}</strong></div>
            )}
            <p className="muted" style={{ fontSize: 12, marginTop: 10 }}>Taxes non appliquées pour le moment.</p>
          </div>

          <div className="box doc-sec doc-assist">
            <h2>Assistant budget</h2>
            <label className="sum-row"><span>Budget du client ($)</span><input className="input" inputMode="decimal" value={d.budget || ''} placeholder="ex. 250" onChange={(e) => set('budget', numIn(e.target.value))} /></label>
            {budget ? <p className={'assist-gap ' + (round2(budget - t.total) < 0 ? 'over' : 'ok')}>{gapMsg(t.total)}</p> : null}
            <div className="assist-block">
              <strong>1. Selon les invités</strong>
              <p className="muted">Propose des quantités pour {d.guests || '…'} invités : 1 boisson et 1 brochette ou salade par personne, 1 plat principal par personne, et des bouchées réparties entre les plats.</p>
              <label className="sum-row"><span>Bouchées par invité</span><input className="input" inputMode="numeric" value={bites} onChange={(e) => set('bites_per_guest', Math.max(1, Math.round(numIn(e.target.value))) || 7)} /></label>
              <button type="button" className="btn btn-dark btn-sm btn-block" onClick={proposeByGuests}>Proposer les quantités</button>
            </div>
            <div className="assist-block">
              <strong>2. Ajuster au budget</strong>
              <div className="seg" style={{ marginTop: 6 }}>
                <button type="button" className={mode === 'qty' ? 'on' : ''} onClick={() => setMode('qty')}>Changer les quantités</button>
                <button type="button" className={mode === 'price' ? 'on' : ''} onClick={() => setMode('price')}>Changer les prix</button>
              </div>
              <p className="muted">Les frais fixes (préparation, présentation…) ne bougent pas. En mode quantités, les boissons restent à 1 par invité et les quantités sont arrondies proprement.</p>
              <button type="button" className="btn btn-primary btn-sm btn-block" onClick={fit}>Ajuster au budget</button>
            </div>
            {hint ? <p className="assist-hint" role="status">{hint}</p> : null}
            {undo ? <button type="button" className="link-btn" onClick={() => { setD((x) => ({ ...x, items: undo })); setUndo(null); setHint('Modification annulée.'); }}>↺ Annuler la dernière proposition</button> : null}
          </div>

          <div className="box doc-sec">
            <h2>Actions</h2>
            <div style={{ display: 'grid', gap: 10 }}>
              <button type="button" className="btn btn-primary btn-sm btn-block" onClick={saveThenPdf} disabled={pending}>Aperçu &amp; télécharger le PDF</button>
              {quote ? (
                <form action={convertDocAction} onSubmit={(e) => { if (dirty && !confirm('Des modifications ne sont pas enregistrées. Continuer quand même ?')) e.preventDefault(); }}>
                  <input type="hidden" name="id" value={d.id} /><input type="hidden" name="to" value="invoice" />
                  <button type="submit" className="btn btn-dark btn-sm btn-block">Créer la facture à partir de ce devis</button>
                </form>
              ) : null}
              <form action={convertDocAction}>
                <input type="hidden" name="id" value={d.id} /><input type="hidden" name="to" value={d.kind} />
                <button type="submit" className="btn btn-outline btn-sm btn-block">Dupliquer</button>
              </form>
              <form action={deleteDocAction} onSubmit={(e) => { if (!confirm(`Supprimer définitivement ${d.number} ?`)) e.preventDefault(); }}>
                <input type="hidden" name="id" value={d.id} />
                <button type="submit" className="link-btn" style={{ color: '#B3261E' }}>Supprimer ce document</button>
              </form>
            </div>
            {d.source ? <p className="muted" style={{ fontSize: 12, marginTop: 10 }}>Créé à partir de {d.source.startsWith('catering:') ? 'une demande traiteur' : d.source}.</p> : null}
          </div>
        </aside>
      </div>
    </div>
  );
}
