'use client';
import Link from 'next/link';

export function PrintBar({ id, number }: { id: string; number: string }) {
  return (
    <div className="pd-bar">
      <Link href={'/admin/documents/' + id}>← Modifier {number}</Link>
      <span>Dans la fenêtre d&apos;impression, choisissez « Enregistrer au format PDF », format Lettre, marges : aucune, et cochez « Graphiques d&apos;arrière-plan ».</span>
      <button type="button" onClick={() => window.print()}>Télécharger le PDF / Imprimer</button>
    </div>
  );
}
