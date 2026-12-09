import type { DocItem } from './types';
import { round2 } from './format';

/** Une ligne « frais fixes » (ex. préparation, livraison) n'est jamais modifiée par l'assistant. */
export const isFixed = (it: DocItem) => (it.qty <= 1 && !it.unit.trim()) || /pr[ée]paration|presentation|présentation|frais|fee|service|location|rental|deposit|dépôt/i.test(it.name);

const step = (q: number) => (q < 20 ? 1 : q < 60 ? 5 : 10);
const roundQty = (q: number) => { const s = step(q); return Math.max(1, Math.round(q / s) * s); };
const sum = (items: DocItem[]) => round2(items.reduce((s, it) => s + round2(it.qty * it.price), 0));

type Kind = 'drink' | 'main' | 'bite' | 'each' | 'fixed';
export function kindOf(it: DocItem): Kind {
  const n = (it.name + ' ' + it.unit).toLowerCase();
  if (isFixed(it)) return 'fixed';
  if (/\b(water|eau|juices?|jus|sodas?|drinks?|boissons?|bissap|gingembre|ginger|coffee|café|tea|thé|cans?|bottles?|bouteilles?|canettes?)\b/.test(n)) return 'drink';
  if (/\b(plates?|assiettes?|plat principal|mains?|riz|rice|pondu|poulet|chicken|poisson|fish|ndol[eé]?|moambe|stew|ragoût|attiéké|fufu|ugali|trays?|plateaux?)\b/.test(n)) return 'main';
  if (/\b(kebabs?|brochettes?|skewers?|fruits?|salads?|salades?|cups?|verrines?|portions?)\b/.test(n)) return 'each';
  return 'bite';
}

/** Quantités raisonnables selon le nombre d'invités. */
export function suggestByGuests(items: DocItem[], guests: number, bitesPerGuest = 7): DocItem[] {
  const kinds = items.map(kindOf);
  const count = (k: Kind) => kinds.filter((x) => x === k).length || 1;
  return items.map((it, i) => {
    const k = kinds[i];
    if (k === 'fixed') return it;
    const per = k === 'drink' ? guests / count('drink') : k === 'main' ? (guests * 1.1) / count('main') : k === 'each' ? guests / count('each') : (guests * bitesPerGuest) / count('bite');
    return { ...it, qty: roundQty(per) };
  });
}

/** Ajuste les quantités (prix gardés) ou les prix (quantités gardées) pour approcher le budget. */
export function fitBudget(items: DocItem[], budget: number, discount: number, mode: 'qty' | 'price', keepDrinks = false): DocItem[] {
  // En mode quantités, on garde les boissons (1 par invité) : on joue sur la nourriture.
  const lock = (it: DocItem) => isFixed(it) || (keepDrinks && mode === 'qty' && kindOf(it) === 'drink');
  const fixed = sum(items.filter(lock));
  const flex = items.filter((it) => !lock(it) && it.qty > 0 && it.price > 0);
  const S = sum(flex);
  const target = budget + discount - fixed;
  if (S <= 0 || target <= 0) return items;
  const f = target / S;
  if (mode === 'price') {
    let out = items.map((it) => (isFixed(it) || it.qty <= 0 || it.price <= 0 ? it : { ...it, price: Math.max(0.05, Math.round((it.price * f) / 0.05) * 0.05) }));
    out = out.map((it) => ({ ...it, price: round2(it.price) }));
    // Ajuste au cent près sur la ligne qui a la plus grande quantité.
    const diff = round2(budget + discount - sum(out));
    const idx = out.reduce((best, it, i) => (!isFixed(it) && it.price > 0 && (best < 0 || it.qty > out[best].qty) ? i : best), -1);
    if (idx >= 0 && Math.abs(diff) > 0) {
      const it = out[idx];
      const np = round2(it.price + diff / it.qty);
      if (np > 0 && Math.abs(round2(np * it.qty) - round2(it.price * it.qty + diff)) < 0.01) out[idx] = { ...it, price: np };
    }
    return out;
  }
  let out = items.map((it) => (lock(it) || it.qty <= 0 || it.price <= 0 ? it : { ...it, qty: roundQty(it.qty * f) }));
  // Rapproche du budget sans le dépasser : on ajoute / retire un pas sur la ligne qui rapproche le plus.
  for (let k = 0; k < 60; k++) {
    const gap = round2(budget + discount - sum(out)); // > 0 : il reste de l'argent ; < 0 : dépassement
    let bi = -1, bd = 0, bg = gap < 0 ? Infinity : gap;
    out.forEach((it, i) => {
      if (lock(it) || it.price <= 0) return;
      for (const dir of [1, -1]) {
        const s = step(dir > 0 ? it.qty : Math.max(1, it.qty - 1));
        if (it.qty + dir * s < 1) continue;
        const ng = round2(gap - dir * s * it.price);
        const ok = gap < 0 ? (ng >= 0 ? ng < (bg === Infinity ? Infinity : bg) || bg === Infinity || bg < 0 : Math.abs(ng) < Math.abs(gap)) : ng >= 0 && ng < bg;
        if (ok) { bi = i; bd = dir; bg = ng; }
      }
    });
    if (bi < 0) break;
    out = out.map((it, j) => (j === bi ? { ...it, qty: it.qty + bd * step(bd > 0 ? it.qty : Math.max(1, it.qty - 1)) } : it));
  }
  return out;
}
