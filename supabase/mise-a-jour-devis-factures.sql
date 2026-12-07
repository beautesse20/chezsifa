-- Chez Sifa : mise à jour « Devis & factures » + photos
-- À coller dans Supabase → SQL Editor → Run. Sans danger si on le relance.

create table if not exists documents (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('quote', 'invoice')),
  number text not null unique,
  status text not null default 'draft',
  client_name text,
  total numeric(10,2) not null default 0,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists documents_created_idx on documents (created_at desc);

-- Accès uniquement par le serveur (clé service) : aucune lecture publique.
alter table documents enable row level security;

-- Dossier des photos des plats (lecture publique, envoi par le serveur seulement).
insert into storage.buckets (id, name, public) values ('photos', 'photos', true)
on conflict (id) do update set public = true;
