-- Keep the signed agreement and checkout on the same Central-time deadline.
alter table public.studio_bf_offer drop constraint studio_bf_offer_deadline_check;
update public.studio_bf_offer
   set deadline = timestamptz '2026-11-30 17:00 America/Chicago'
 where campaign = 'studio-2026';
alter table public.studio_bf_offer add constraint studio_bf_offer_deadline_check
  check (deadline = timestamptz '2026-11-30 17:00 America/Chicago');
