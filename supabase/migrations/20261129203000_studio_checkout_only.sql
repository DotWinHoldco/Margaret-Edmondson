-- Existing signed receipts remain valid. Only a Stripe checkout may be selected now.
alter table public.studio_bf_acceptance
  add constraint studio_bf_new_acceptance_uses_checkout
  check (channel = 'checkout') not valid;
