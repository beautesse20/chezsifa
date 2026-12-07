import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { currentAdmin } from '@/lib/auth';
import { getStore } from '@/lib/store';
import { docTotals, lineTotal } from '@/lib/docs';
import { money, TAX_NOTE } from '@/lib/format';
import { PrintBar } from './PrintBar';
import './print.css';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const d = await getStore().getDoc(id).catch(() => null);
  return { title: d ? `CHEZ SIFA ${d.number}${d.client_name ? ' – ' + d.client_name : ''}` : 'Document', robots: { index: false } };
}

const fmtDate = (iso: string, lang: 'fr' | 'en') => iso ? new Date(iso + 'T12:00:00').toLocaleDateString(lang === 'fr' ? 'fr-CA' : 'en-CA', { day: 'numeric', month: 'long', year: 'numeric' }) : '';

export default async function PrintDoc({ params }: { params: Promise<{ id: string }> }) {
  if (!(await currentAdmin())) redirect('/admin/login');
  const { id } = await params;
  const store = getStore();
  const [d, settings] = await Promise.all([store.getDoc(id), store.getSettings()]);
  if (!d) notFound();
  const fr = d.lang === 'fr';
  const L = (a: string, b: string) => (fr ? a : b);
  const t = docTotals(d);
  const quote = d.kind === 'quote';
  const m = (v: number) => money(v, d.lang);
  const meta = [
    [quote ? L('Devis n°', 'Quote No.') : L('Facture n°', 'Invoice No.'), d.number],
    [L('Date', 'Date'), fmtDate(d.issue_date, d.lang)],
    d.event_date ? [L('Événement', 'Event date'), fmtDate(d.event_date, d.lang)] : null,
    d.guests ? [L('Invités', 'Guests'), String(d.guests)] : null,
    d.occasion ? [L('Occasion', 'Occasion'), d.occasion] : null
  ].filter(Boolean) as string[][];
  const terms = d.terms.split('\n').map((x) => x.trim()).filter(Boolean);
  const paidAll = !quote && t.total > 0 && t.balance <= 0;

  return (
    <div className="pd-root">
      <PrintBar id={d.id} number={d.number} />
      <div className="pd-frame" aria-hidden="true"><i /><i /><i /><i /></div>
      <div className="pd-paper">
        <table className="pd-flow"><thead><tr><td><div className="pd-space-top" /></td></tr></thead>
          <tfoot><tr><td><div className="pd-space-bottom" /></td></tr></tfoot>
          <tbody><tr><td>
            <header className="pd-head">
              <div className="pd-brand">CHEZ SIFA</div>
              <div className="pd-sub">Take Out &amp; Catering</div>
              <div className="pd-script">{d.title || (quote ? L('Proposition traiteur', 'Catering Proposal') : L('Facture', 'Invoice'))}</div>
              <div className="pd-orn"><i /><b /><i /></div>
            </header>

            <div className="pd-band">
              {meta.map(([k, v]) => <div key={k}><span>{k}</span><strong>{v}</strong></div>)}
              <div><span>{L('Total', 'Total')}</span><strong>CAD {m(t.total)}</strong></div>
            </div>

            <div className="pd-parties">
              <div>
                <span className="pd-lbl">{quote ? L('Préparé pour', 'Prepared for') : L('Facturé à', 'Billed to')}</span>
                <p className="pd-client">{d.client_name || '—'}</p>
                {d.client_company ? <p>{d.client_company}</p> : null}
                {d.client_email ? <p>{d.client_email}</p> : null}
                {d.client_phone ? <p>{d.client_phone}</p> : null}
                {d.service ? <p className="pd-service">{d.service}</p> : null}
              </div>
              <div style={{ textAlign: 'right' }}>
                <span className="pd-lbl">{L('De', 'From')}</span>
                <p className="pd-client">CHEZ SIFA</p>
                <p>Surrey, {L('C.-B.', 'BC')}</p>
                <p>{settings.phone}</p>
                <p>chezsifa@gmail.com</p>
              </div>
            </div>

            <h3 className="pd-h3">{quote ? L('Menu proposé', 'Proposed Menu') : L('Détail', 'Details')}</h3>
            <div className="pd-items">
              <div className="pd-ih"><span /><span>{L('Article', 'Item')}</span><span>{L('Qté', 'Qty')}</span><span>{L('Prix unit.', 'Unit price')}</span><span>{L('Montant', 'Amount')}</span></div>
              {d.items.map((it, i) => (
                <div className="pd-it" key={i}>
                  <span className="pd-num">{i + 1}</span>
                  <div>
                    <div className="pd-name">{it.name}</div>
                    {it.desc ? <ul>{it.desc.split('\n').filter((x) => x.trim()).map((x, k) => <li key={k}>{x.trim()}</li>)}</ul> : null}
                  </div>
                  <span className="pd-qty">{it.qty}{it.unit ? ' ' + it.unit : ''}</span>
                  <span>{m(it.price)}</span>
                  <strong>{m(lineTotal(it))}</strong>
                </div>
              ))}
            </div>

            <div className="pd-totals-wrap">
              <div className="pd-notes">
                {d.notes ? <p className="pd-note">{d.notes}</p> : null}
                <p className="pd-tax">{fr ? TAX_NOTE.fr : TAX_NOTE.en}</p>
              </div>
              <div className="pd-totals">
                <div><span>{L('Sous-total', 'Subtotal')}</span><span>{m(t.subtotal)}</span></div>
                {t.discount ? <div><span>{L('Remise', 'Discount')}</span><span>−{m(t.discount)}</span></div> : null}
                <div className="big"><span>{L('Total', 'Total')}</span><span>CAD {m(t.total)}</span></div>
                {quote && t.deposit ? <>
                  <div><span>{L('Acompte à la confirmation', 'Deposit to confirm')}</span><span>{m(t.deposit)}</span></div>
                  <div><span>{L('Solde au ramassage', 'Balance at pickup')}</span><span>{m(t.afterDeposit)}</span></div>
                </> : null}
                {!quote && t.paid ? <div><span>{L('Déjà payé', 'Paid')}</span><span>−{m(t.paid)}</span></div> : null}
                {!quote ? <div className="due"><span>{L('Reste à payer', 'Balance due')}</span><span>{m(t.balance)}</span></div> : null}
              </div>
            </div>
            {paidAll ? <div className="pd-stamp">{L('PAYÉ', 'PAID')}</div> : null}

            <div className="pd-cols">
              <div>
                <h4>{L('Paiement', 'Payment')}</h4>
                {paidAll ? <ul><li>{L('Paiement reçu en totalité. Merci !', 'Payment received in full. Thank you!')}</li></ul> : <ul>
                  <li>{L('Virement Interac à ', 'Interac e-Transfer to ')}<strong>{settings.interac_email}</strong></li>
                  <li>{L('Indiquez ', 'Please include ')}<strong>{d.number}</strong>{L(' dans le message.', ' in the message.')}</li>
                  {quote && t.deposit ? <li>{L(`Acompte de ${m(t.deposit)} pour confirmer la commande.`, `A deposit of ${m(t.deposit)} confirms the order.`)}</li> : null}
                </ul>}
              </div>
              <div>
                <h4>{L('Conditions', 'Terms')}</h4>
                <ul>{(paidAll ? terms.filter((x) => !/balance|solde/i.test(x)) : terms).map((x, i) => <li key={i}>{x}</li>)}</ul>
              </div>
            </div>

            {quote ? (
              <div className="pd-sign">
                <h4>{L('Acceptation du client', 'Client Acceptance')}</h4>
                <p className="pd-signp">{L('En signant, le client accepte cette proposition et ses conditions.', 'By signing below, the client accepts this proposal and its terms.')}</p>
                <div className="pd-sign-grid">
                  <div><div className="ln" /><span>{L('Nom du client', 'Client name')}</span></div>
                  <div><div className="ln" /><span>{L('Signature', 'Signature')}</span></div>
                  <div><div className="ln" /><span>{L('Date', 'Date')}</span></div>
                </div>
              </div>
            ) : null}

            <footer className="pd-thanks">
              <div className="pd-orn"><i /><b /><i /></div>
              <div className="pd-script small">{L('Merci d\'avoir choisi Chez Sifa', 'Thank you for choosing Chez Sifa')}</div>
              <p>{L('Préparé avec soin. Joliment présenté. Fait maison.', 'Freshly prepared. Beautifully presented. Made with care.')}</p>
              <p className="pd-contact">{settings.phone} · chezsifa@gmail.com · chezsifa.vercel.app</p>
            </footer>
          </td></tr></tbody>
        </table>
      </div>
    </div>
  );
}
