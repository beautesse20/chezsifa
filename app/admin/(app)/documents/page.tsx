import Link from 'next/link';
import { getStore } from '@/lib/store';
import { money, shortDate } from '@/lib/format';
import { DOC_STATUS, docTotals } from '@/lib/docs';
import type { BizDoc } from '@/lib/types';
import { newDocAction } from '../../actions';

const SQL_FILE = 'supabase/mise-a-jour-devis-factures.sql';

export default async function DocumentsPage({ searchParams }: { searchParams: Promise<{ err?: string }> }) {
  const { err } = await searchParams;
  let docs: BizDoc[] = [];
  let missing = false;
  try { docs = await getStore().listDocs(); } catch (e) { missing = /documents/i.test(String(e)); if (!missing) throw e; }
  const NewBtn = ({ kind, label, primary }: { kind: 'quote' | 'invoice'; label: string; primary?: boolean }) => (
    <form action={newDocAction} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
      <input type="hidden" name="kind" value={kind} />
      <select name="lang" className="select" aria-label="Langue du document" style={{ minHeight: 40, padding: '6px 10px', width: 'auto', fontSize: 13 }} defaultValue="en">
        <option value="en">English</option><option value="fr">Français</option>
      </select>
      <button type="submit" className={'btn btn-sm ' + (primary ? 'btn-primary' : 'btn-dark')}>{label}</button>
    </form>
  );
  return (
    <>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16 }}>
        <div><h1>Devis &amp; factures</h1><p className="muted">Créez un devis ou une facture élégante, ajustez les plats, quantités et prix, puis téléchargez le PDF.</p></div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
          <NewBtn kind="quote" label="+ Nouveau devis" primary />
          <NewBtn kind="invoice" label="+ Nouvelle facture" />
        </div>
      </div>
      {err ? <div className="box" style={{ padding: 16, borderColor: '#E7B4AE', background: '#FDF1EF', color: '#8A2A20' }}>{err}</div> : null}
      {missing ? (
        <div className="box" style={{ padding: 22 }}>
          <h2 style={{ fontSize: 22, marginBottom: 8 }}>Une petite mise à jour de la base de données est nécessaire</h2>
          <ol style={{ paddingLeft: 20, lineHeight: 1.8 }}>
            <li>Ouvrez Supabase → votre projet → <strong>SQL Editor</strong> → <strong>New query</strong>.</li>
            <li>Collez le contenu du fichier <code>{SQL_FILE}</code> (dans le dépôt GitHub) puis cliquez sur <strong>Run</strong>.</li>
            <li>Revenez ici et rechargez la page.</li>
          </ol>
        </div>
      ) : (
        <div className="box" style={{ overflow: 'hidden' }}>
          {docs.length === 0 ? <p className="muted" style={{ padding: 22 }}>Aucun document pour l&apos;instant. Commencez par « Nouveau devis », ou depuis une demande traiteur.</p> : (
            <div className="tbl-wrap">
              <table className="tbl">
                <thead><tr><th>Numéro</th><th>Type</th><th>Client</th><th>Événement</th><th>Total</th><th>Statut</th><th /></tr></thead>
                <tbody>
                  {docs.map((d) => {
                    const t = docTotals(d);
                    return (
                      <tr key={d.id}>
                        <td style={{ fontWeight: 800, whiteSpace: 'nowrap' }}><Link href={'/admin/documents/' + d.id}>{d.number}</Link></td>
                        <td>{d.kind === 'quote' ? 'Devis' : 'Facture'}</td>
                        <td>{d.client_name || <span className="muted">—</span>}{d.client_company ? <div className="muted" style={{ fontSize: 12 }}>{d.client_company}</div> : null}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>{d.event_date ? shortDate(d.event_date, 'fr') : <span className="muted">—</span>}</td>
                        <td style={{ fontWeight: 700 }}>{money(t.total)}{d.kind === 'invoice' && t.balance > 0 && t.paid > 0 ? <div className="muted" style={{ fontSize: 12 }}>reste {money(t.balance)}</div> : null}</td>
                        <td><span className={'pill doc-st-' + d.status}>{DOC_STATUS[d.status]}</span></td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <Link href={'/admin/documents/' + d.id} className="btn btn-outline btn-sm" style={{ marginRight: 6 }}>Modifier</Link>
                          <a href={'/admin/print/' + d.id} target="_blank" rel="noopener" className="btn btn-dark btn-sm">PDF</a>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </>
  );
}
