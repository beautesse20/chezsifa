import { getStore } from '@/lib/store';
import { shortDate } from '@/lib/format';
import { CateringStatus } from '../widgets';
import { newDocAction } from '../../actions';

export default async function CateringAdminPage() {
  const list = await getStore().listCatering();
  return (
    <>
      <div><h1>Demandes traiteur</h1><p className="muted">Les demandes de devis envoyées depuis l&apos;espace traiteur.</p></div>
      <div className="box" style={{ overflow: 'hidden' }}>
        {list.length === 0 ? <p className="muted" style={{ padding: 22 }}>Aucune demande pour l&apos;instant.</p> : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>Reçue</th><th>Événement</th><th>Invités</th><th>Date</th><th>Contact</th><th>Détails</th><th>Statut</th><th /></tr></thead>
              <tbody>
                {list.map((r) => (
                  <tr key={r.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{new Date(r.created_at).toLocaleDateString('fr-CA', { day: 'numeric', month: 'short' })}</td>
                    <td style={{ fontWeight: 700 }}>{r.event_type}</td>
                    <td>{r.guests}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{r.event_date ? shortDate(r.event_date, 'fr') : 'à définir'}</td>
                    <td>{r.name}<div className="muted" style={{ fontSize: 12 }}><a href={'tel:' + r.phone}>{r.phone}</a></div>{r.email ? <div className="muted" style={{ fontSize: 12 }}><a href={'mailto:' + r.email}>{r.email}</a></div> : null}</td>
                    <td style={{ maxWidth: 360, fontSize: 13, whiteSpace: 'pre-line' }}>{r.details || '—'}</td>
                    <td><CateringStatus id={r.id} status={r.status} /></td>
                    <td>
                      <form action={newDocAction}>
                        <input type="hidden" name="kind" value="quote" /><input type="hidden" name="from" value={r.id} /><input type="hidden" name="lang" value="en" />
                        <button type="submit" className="btn btn-primary btn-sm" style={{ whiteSpace: 'nowrap' }}>Préparer le devis</button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
