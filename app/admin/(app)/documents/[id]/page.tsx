import { notFound } from 'next/navigation';
import { getStore } from '@/lib/store';
import { DocEditor } from './DocEditor';

export default async function DocPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const store = getStore();
  const [doc, catalog] = await Promise.all([store.getDoc(id), store.getCatalog({ includeInactive: true })]);
  if (!doc) notFound();
  const menu = catalog.categories.map((c) => ({
    cat: c.fr,
    items: catalog.products.filter((p) => p.cat === c.id).flatMap((p) => {
      const base = { fr: p.fr, en: p.en, dfr: p.dfr || '', den: p.den || '' };
      if (p.sizes === 'rl' && p.l) return [{ ...base, id: p.id + ':r', size: 'Regular', price: p.r }, { ...base, id: p.id + ':l', size: 'Large', price: p.l }];
      if (p.sizes === 'ml' && p.l) return [{ ...base, id: p.id + ':r', size: '250 ml', price: p.r }, { ...base, id: p.id + ':l', size: '500 ml', price: p.l }];
      if (p.sizes === 'pack') return [{ ...base, id: p.id + ':p', size: '5 pcs', price: p.r }];
      return [{ ...base, id: p.id, size: '', price: p.r }];
    })
  }));
  return <DocEditor initial={doc} menu={menu} />;
}
