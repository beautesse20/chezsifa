import path from 'node:path';
import { Document, Font, Page, StyleSheet, Text, View } from '@react-pdf/renderer';
import type { BizDoc, Settings } from '../types';
import { docTotals, lineTotal } from '../docs';

/* Polices embarquées (fichiers TTF dans assets/pdf-fonts) : rendu identique partout. */
const F = (f: string) => path.join(process.cwd(), 'assets', 'pdf-fonts', f);
let registered = false;
function registerFonts() {
  if (registered) return;
  Font.register({ family: 'Serif', fonts: [
    { src: F('cormorant-500.ttf'), fontWeight: 500 }, { src: F('cormorant-600.ttf'), fontWeight: 600 }, { src: F('cormorant-700.ttf'), fontWeight: 700 },
    { src: F('cormorant-500i.ttf'), fontWeight: 500, fontStyle: 'italic' }, { src: F('cormorant-600i.ttf'), fontWeight: 600, fontStyle: 'italic' }
  ] });
  Font.register({ family: 'Script', src: F('greatvibes.ttf') });
  Font.register({ family: 'Sans', fonts: [
    { src: F('montserrat-300.ttf'), fontWeight: 300 }, { src: F('montserrat-400.ttf'), fontWeight: 400 },
    { src: F('montserrat-500.ttf'), fontWeight: 500 }, { src: F('montserrat-600.ttf'), fontWeight: 600 }
  ] });
  Font.registerHyphenationCallback((w) => [w]);
  registered = true;
}

const GOLD = '#B08A3E', GOLD2 = '#CDAE6C', INK = '#1D1A16', MUTED = '#6B6257', BODY = '#3A342D', IVORY = '#FBF8F1', LINE = '#E2D4B4';

const s = StyleSheet.create({
  page: { backgroundColor: IVORY, paddingTop: 58, paddingBottom: 66, paddingHorizontal: 64, fontFamily: 'Sans', fontWeight: 300, fontSize: 8.6, color: INK },
  frame: { position: 'absolute', top: 23, left: 23, right: 23, bottom: 23, borderWidth: 0.9, borderColor: GOLD2 },
  frameIn: { position: 'absolute', top: 4, left: 4, right: 4, bottom: 4, borderWidth: 0.4, borderColor: GOLD2 },
  dm: { position: 'absolute', width: 7, height: 7, backgroundColor: GOLD, transform: 'rotate(45deg)' },
  foot: { position: 'absolute', left: 0, right: 0, bottom: 36, textAlign: 'center', fontSize: 6.3, letterSpacing: 1.4, color: MUTED },
  center: { alignItems: 'center' },
  brand: { fontFamily: 'Serif', fontWeight: 600, fontSize: 27, letterSpacing: 8.5, textAlign: 'center', marginLeft: 8.5 },
  sub: { fontWeight: 500, fontSize: 5.8, letterSpacing: 3, color: GOLD, textAlign: 'center', marginTop: 5, marginLeft: 3 },
  script: { fontFamily: 'Script', fontSize: 25, color: GOLD, textAlign: 'center', marginTop: 9 },
  ornRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  ornLine: { width: 64, height: 0.5, backgroundColor: GOLD2 },
  ornDot: { width: 4, height: 4, backgroundColor: GOLD, transform: 'rotate(45deg)', marginHorizontal: 7 },
  band: { flexDirection: 'row', borderTopWidth: 0.6, borderBottomWidth: 0.6, borderColor: GOLD2, marginTop: 20, paddingVertical: 8 },
  cell: { flex: 1, alignItems: 'center', borderRightWidth: 0.4, borderColor: LINE, paddingHorizontal: 3 },
  lbl: { fontWeight: 600, fontSize: 5.3, letterSpacing: 1.6, color: GOLD, textTransform: 'uppercase' },
  val: { fontFamily: 'Serif', fontWeight: 600, fontSize: 10.8, marginTop: 3, textAlign: 'center' },
  parties: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 16, fontSize: 8, color: BODY },
  client: { fontFamily: 'Serif', fontWeight: 700, fontSize: 12.5, color: INK, marginTop: 3, marginBottom: 1.5 },
  h3: { fontFamily: 'Serif', fontWeight: 600, fontSize: 13, letterSpacing: 4, textAlign: 'center', marginLeft: 4 },
  h3sub: { fontFamily: 'Serif', fontStyle: 'italic', fontWeight: 500, fontSize: 10, color: MUTED, textAlign: 'center', marginTop: 3, marginBottom: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  item: { width: '47.5%', flexDirection: 'row', marginBottom: 18 },
  num: { fontFamily: 'Serif', fontStyle: 'italic', fontWeight: 600, fontSize: 27, color: GOLD2, width: 22, lineHeight: 1, marginTop: -3 },
  iname: { fontFamily: 'Serif', fontWeight: 700, fontSize: 12.6, lineHeight: 1.15 },
  iqty: { fontWeight: 600, fontSize: 5.6, letterSpacing: 1.5, color: GOLD, marginTop: 2.5, marginBottom: 4, textTransform: 'uppercase' },
  bullet: { flexDirection: 'row', marginBottom: 1.6 },
  bdot: { width: 3, height: 3, backgroundColor: GOLD2, transform: 'rotate(45deg)', marginTop: 4, marginRight: 6 },
  btxt: { flex: 1, fontSize: 8.2, lineHeight: 1.5, color: BODY },
  note: { fontFamily: 'Serif', fontStyle: 'italic', fontWeight: 500, fontSize: 10.5, color: MUTED, textAlign: 'center', marginTop: 8 },
  lead: { flexDirection: 'row', alignItems: 'flex-end', paddingVertical: 5.2 },
  lname: { fontFamily: 'Serif', fontWeight: 600, fontSize: 11.2 },
  dots: { flexGrow: 1, borderBottomWidth: 0.8, borderBottomStyle: 'dotted', borderColor: '#C9B78E', marginHorizontal: 6, marginBottom: 3 },
  lqty: { fontSize: 8.2, color: MUTED, width: 74, textAlign: 'right' },
  lamt: { fontWeight: 500, fontSize: 8.8, width: 64, textAlign: 'right' },
  ltotal: { borderTopWidth: 0.6, borderColor: GOLD2, marginTop: 5, paddingTop: 9 },
  ltotTxt: { fontFamily: 'Serif', fontWeight: 700, fontSize: 14, color: GOLD },
  boxes: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 22 },
  box: { width: '31.5%', borderWidth: 0.6, borderColor: GOLD2, backgroundColor: '#FFFFFF', paddingVertical: 10, alignItems: 'center' },
  big: { fontFamily: 'Serif', fontWeight: 700, fontSize: 19, marginTop: 3 },
  small: { fontSize: 6.4, color: MUTED, marginTop: 2 },
  cols: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 20 },
  col: { width: '47.5%' },
  h5: { fontFamily: 'Serif', fontWeight: 700, fontSize: 10.5, letterSpacing: 2.2, marginBottom: 7, textTransform: 'uppercase' },
  signGrid: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  signCell: { width: '30%' },
  signLine: { borderBottomWidth: 0.6, borderColor: INK, height: 24, justifyContent: 'flex-end', paddingBottom: 3 },
  signLbl: { fontWeight: 500, fontSize: 5.4, letterSpacing: 1.5, color: MUTED, marginTop: 4, textTransform: 'uppercase' },
  thanks: { fontFamily: 'Script', fontSize: 20, color: GOLD, textAlign: 'center', marginTop: 6 },
  stamp: { alignSelf: 'flex-end', marginTop: 14, marginRight: 10, width: 96, height: 32, borderWidth: 2, borderColor: '#2E7D4F', borderRadius: 5, alignItems: 'center', justifyContent: 'center', transform: 'rotate(-6deg)' },
  stampTxt: { color: '#2E7D4F', fontWeight: 600, fontSize: 14, letterSpacing: 4, marginLeft: 4 }
});

const Orn = ({ mt = 6 }: { mt?: number }) => (
  <View style={[s.ornRow, { marginTop: mt }]}><View style={s.ornLine} /><View style={s.ornDot} /><View style={s.ornLine} /></View>
);
const Bullet = ({ children }: { children: React.ReactNode }) => (
  <View style={s.bullet} wrap={false}><View style={s.bdot} /><Text style={s.btxt}>{children}</Text></View>
);

function Chrome({ contact }: { contact: string }) {
  return (
    <>
      <View style={s.frame} fixed><View style={s.frameIn} /></View>
      <View style={[s.dm, { top: 19.5, left: 19.5 }]} fixed /><View style={[s.dm, { top: 19.5, right: 19.5 }]} fixed />
      <View style={[s.dm, { bottom: 19.5, left: 19.5 }]} fixed /><View style={[s.dm, { bottom: 19.5, right: 19.5 }]} fixed />
      <Text style={s.foot} fixed>{contact}</Text>
    </>
  );
}

export function DocPdf({ d, settings }: { d: BizDoc; settings: Settings }) {
  registerFonts();
  const fr = d.lang === 'fr';
  const L = (a: string, b: string) => (fr ? a : b);
  const quote = d.kind === 'quote';
  const t = docTotals(d);
  const money = (v: number) => (fr ? v.toFixed(2).replace('.', ',') + ' $' : '$' + v.toFixed(2));
  const date = (iso: string) => (iso ? new Date(iso + 'T12:00:00').toLocaleDateString(fr ? 'fr-CA' : 'en-CA', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
  const contact = `${settings.phone}   ·   chezsifa@gmail.com   ·   chezsifa.vercel.app`;
  const items = d.items.filter((it) => it.name.trim());
  const qtyLabel = (q: number, u: string) => `${q}${u ? ' ' + u : ''}`;
  const band = [
    [quote ? L('Devis n°', 'Quote No.') : L('Facture n°', 'Invoice No.'), d.number],
    d.event_date ? [L('Événement', 'Event date'), date(d.event_date)] : [L('Date', 'Date'), date(d.issue_date)],
    d.guests ? [L('Invités', 'Guests'), String(d.guests)] : null,
    d.occasion ? [L('Occasion', 'Occasion'), d.occasion] : null,
    [L('Total', 'Proposed total'), (fr ? '' : 'CAD ') + money(t.total)]
  ].filter(Boolean) as string[][];
  if (!quote) band[band.length - 1][0] = L('Total', 'Total');
  const terms = d.terms.split('\n').map((x) => x.trim()).filter(Boolean);
  const paidAll = !quote && t.total > 0 && t.balance <= 0;
  const shownTerms = paidAll ? terms.filter((x) => !/balance|solde/i.test(x)) : terms;
  const payLines = paidAll
    ? [L('Paiement reçu en totalité. Merci !', 'Payment received in full. Thank you!')]
    : [
        L(`Virement Interac à ${settings.interac_email}`, `Interac e-Transfer to ${settings.interac_email}`),
        L(`Indiquez ${d.number} dans le message du virement.`, `Please include ${d.number} in the transfer message.`),
        ...(quote && t.deposit ? [L(`Un acompte de ${money(t.deposit)} confirme la commande ; la préparation commence à sa réception.`, `A deposit of ${money(t.deposit)} confirms the order; preparation begins once it is received.`),
          L(`Le solde de ${money(t.afterDeposit)} est dû au plus tard au ramassage.`, `The balance of ${money(t.afterDeposit)} is due at or before pickup.`)] : []),
        ...(!quote && t.balance > 0 ? [L(`Reste à payer : ${money(t.balance)}.`, `Balance due: ${money(t.balance)}.`)] : [])
      ];
  payLines.push(L('Pour le moment, les taxes ne sont pas appliquées sur nos tarifs.', 'Taxes are not currently applied to our prices.'));
  const boxes = quote
    ? [[L('Total proposé', 'Proposed total'), money(t.total), 'CAD'],
       ...(t.deposit ? [[L('Acompte', 'Advance deposit'), money(t.deposit), L('À l\'acceptation', 'Due upon acceptance')], [L('Solde', 'Balance'), money(t.afterDeposit), L('Au plus tard au ramassage', 'Due at or before pickup')]] : [])]
    : [[L('Total', 'Total'), money(t.total), 'CAD'], [L('Payé', 'Paid'), money(t.paid), ''], [L('Reste à payer', 'Balance due'), money(t.balance), paidAll ? L('Soldé', 'Settled') : '']];

  return (
    <Document title={`CHEZ SIFA ${d.number}${d.client_name ? ' – ' + d.client_name : ''}`} author="Chez Sifa" creator="Chez Sifa">
      {/* ===== Page 1 : présentation et menu ===== */}
      <Page size="LETTER" style={s.page}>
        <Chrome contact={contact} />
        <Text style={s.brand}>CHEZ SIFA</Text>
        <Text style={s.sub}>TAKE OUT &amp; CATERING</Text>
        <Text style={s.script}>{d.title || (quote ? L('Proposition traiteur', 'Catering Proposal') : L('Facture', 'Invoice'))}</Text>
        <Orn />
        <View style={s.band}>
          {band.map(([k, v], i) => (
            <View key={k} style={[s.cell, i === band.length - 1 ? { borderRightWidth: 0 } : {}]}>
              <Text style={s.lbl}>{k}</Text><Text style={s.val}>{v}</Text>
            </View>
          ))}
        </View>
        <View style={s.parties}>
          <View>
            <Text style={s.lbl}>{quote ? L('Préparé pour', 'Prepared for') : L('Facturé à', 'Billed to')}</Text>
            <Text style={s.client}>{d.client_name || '—'}</Text>
            {d.client_company ? <Text>{d.client_company}</Text> : null}
            {[d.client_phone, d.client_email].filter(Boolean).length ? <Text>{[d.client_phone, d.client_email].filter(Boolean).join('   ·   ')}</Text> : null}
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={s.lbl}>{L('Date du document', 'Issued')}</Text>
            <Text style={[s.client, { fontSize: 11 }]}>{date(d.issue_date)}</Text>
            {d.service ? <Text style={{ fontFamily: 'Serif', fontStyle: 'italic', fontWeight: 500, fontSize: 10, color: GOLD }}>{d.service}</Text> : null}
          </View>
        </View>

        <View style={{ marginTop: 26 }}>
          <Text style={s.h3}>{quote ? L('MENU PROPOSÉ', 'PROPOSED MENU') : L('DÉTAIL DE LA COMMANDE', 'ORDER DETAILS')}</Text>
          <Text style={s.h3sub}>{L('Préparé avec soin pour votre événement', 'Freshly prepared for your event')}</Text>
          <View style={s.grid}>
            {items.map((it, i) => (
              <View key={i} style={s.item} wrap={false}>
                <Text style={s.num}>{i + 1}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={s.iname}>{it.name}</Text>
                  <Text style={s.iqty}>{qtyLabel(it.qty, it.unit)}</Text>
                  {it.desc.split('\n').map((x) => x.trim()).filter(Boolean).map((x, k) => <Bullet key={k}>{x}</Bullet>)}
                </View>
              </View>
            ))}
          </View>
          {d.notes ? <View wrap={false}><Orn mt={4} /><Text style={s.note}>{d.notes}</Text></View> : null}
        </View>
      </Page>

      {/* ===== Page 2 : récapitulatif, paiement et acceptation ===== */}
      <Page size="LETTER" style={s.page}>
        <Chrome contact={contact} />
        <Text style={s.h3}>{quote ? L('RÉCAPITULATIF & BUDGET', 'SUMMARY & BUDGET') : L('RÉCAPITULATIF', 'SUMMARY')}</Text>
        <Text style={s.h3sub}>{L('Quantités et prix en dollars canadiens', 'Quantities and prices in Canadian dollars')}</Text>
        {items.map((it, i) => (
          <View key={i} style={s.lead} wrap={false}>
            <Text style={s.lname}>{it.name}</Text>
            <View style={s.dots} />
            <Text style={s.lqty}>{qtyLabel(it.qty, it.unit)}</Text>
            <Text style={s.lamt}>{money(lineTotal(it))}</Text>
          </View>
        ))}
        {t.discount ? (
          <View style={s.lead}><Text style={s.lname}>{L('Remise', 'Discount')}</Text><View style={s.dots} /><Text style={s.lamt}>−{money(t.discount)}</Text></View>
        ) : null}
        <View style={[s.lead, s.ltotal]}>
          <Text style={s.ltotTxt}>Total</Text><View style={s.dots} /><Text style={[s.ltotTxt, { textAlign: 'right' }]}>CAD {money(t.total)}</Text>
        </View>

        <View style={s.boxes} wrap={false}>
          {boxes.map(([k, v, sm]) => (
            <View key={k} style={[s.box, boxes.length === 1 ? { width: '100%' } : {}]}>
              <Text style={s.lbl}>{k}</Text><Text style={s.big}>{v}</Text>{sm ? <Text style={s.small}>{sm}</Text> : null}
            </View>
          ))}
        </View>
        {paidAll ? <View style={s.stamp}><Text style={s.stampTxt}>{L('PAYÉ', 'PAID')}</Text></View> : null}

        <View style={s.cols} wrap={false}>
          <View style={s.col}>
            <Text style={s.h5}>{L('Paiement', 'Payment terms')}</Text>
            {payLines.map((x, i) => <Bullet key={i}>{x}</Bullet>)}
          </View>
          {shownTerms.length ? (
            <View style={s.col}>
              <Text style={s.h5}>{L('Conditions', 'Service information')}</Text>
              {shownTerms.map((x, i) => <Bullet key={i}>{x}</Bullet>)}
            </View>
          ) : null}
        </View>

        {quote ? (
          <View style={{ marginTop: 24 }} wrap={false}>
            <Text style={s.h3}>{L('ACCEPTATION DU CLIENT', 'CLIENT ACCEPTANCE')}</Text>
            <Text style={[s.h3sub, { marginBottom: 6 }]}>{L('En signant, le client accepte cette proposition et ses conditions.', 'By signing below, the client accepts this proposal and its terms.')}</Text>
            <View style={s.signGrid}>
              <View style={s.signCell}><View style={s.signLine} /><Text style={s.signLbl}>{L('Nom du client', 'Client name')}</Text></View>
              <View style={s.signCell}><View style={s.signLine} /><Text style={s.signLbl}>Signature</Text></View>
              <View style={s.signCell}><View style={s.signLine} /><Text style={s.signLbl}>Date</Text></View>
            </View>
          </View>
        ) : null}

        <View style={{ marginTop: 26 }} wrap={false}>
          <Orn />
          <Text style={s.thanks}>{quote ? L('Merci d\'avoir pensé à Chez Sifa', 'Thank you for considering Chez Sifa') : L('Merci d\'avoir choisi Chez Sifa', 'Thank you for choosing Chez Sifa')}</Text>
          <Text style={[s.note, { marginTop: 2 }]}>{L('Préparé avec soin. Joliment présenté. Fait maison.', 'Freshly prepared. Beautifully presented. Made with care.')}</Text>
        </View>
      </Page>
    </Document>
  );
}
