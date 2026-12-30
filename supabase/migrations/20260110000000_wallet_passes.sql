-- =============================================================================
-- Cartes Apple Wallet : enregistrement des appareils pour la mise à jour.
--
-- Un pass installé n'interroge pas le serveur de lui-même. Apple enregistre
-- l'appareil auprès de nous, puis attend une notification APNs pour venir
-- chercher la nouvelle version. Sans cette table, la carte afficherait un solde
-- figé au moment du téléchargement — pire qu'une absence de carte.
-- =============================================================================

create table if not exists public.pass_registrations (
  id                        uuid primary key default gen_random_uuid(),
  business_id               uuid        not null references public.businesses (id) on delete cascade,
  customer_id               uuid        not null references public.customers (id) on delete cascade,
  -- Identifiant d'appareil fourni par Apple, opaque et stable.
  device_library_identifier text        not null,
  -- Jeton APNs de cet appareil pour ce pass. Change si le pass est réinstallé.
  push_token                text        not null,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now(),
  -- Un appareil ne s'enregistre qu'une fois par carte ; une réinstallation
  -- doit remplacer le jeton, pas créer une seconde ligne.
  unique (device_library_identifier, customer_id)
);

create index if not exists pass_registrations_customer_idx
  on public.pass_registrations (customer_id);
create index if not exists pass_registrations_business_idx
  on public.pass_registrations (business_id);

alter table public.pass_registrations enable row level security;

-- Le commerçant voit les appareils de ses propres clients. L'enregistrement,
-- lui, vient d'Apple sans session : il passe par le service role.
drop policy if exists pass_registrations_all on public.pass_registrations;
create policy pass_registrations_all on public.pass_registrations
  for all
  using (business_id = public.current_business_id())
  with check (business_id = public.current_business_id());

-- Apple ne redemande un pass que s'il a changé depuis la date qu'il nous donne.
-- Sans cette colonne, on renverrait toujours tout, ou jamais rien.
alter table public.customers
  add column if not exists pass_updated_at timestamptz not null default now();

create index if not exists customers_pass_updated_idx
  on public.customers (business_id, pass_updated_at);

-- ---------------------------------------------------------------------------
-- La date de modification du pass est tenue par la base, pas par l'application.
-- Les points changent depuis `add_visit`, `redeem_reward` et le parrainage :
-- confier cette mise à jour à chaque appelant, c'est oublier un chemin un jour
-- et livrer une carte périmée sans que personne ne s'en aperçoive.
-- ---------------------------------------------------------------------------
create or replace function public.touch_pass_updated_at()
returns trigger
language plpgsql
as $$
begin
  if new.current_points is distinct from old.current_points
     or new.first_name is distinct from old.first_name then
    new.pass_updated_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists customers_touch_pass on public.customers;
create trigger customers_touch_pass
  before update on public.customers
  for each row
  execute function public.touch_pass_updated_at();
