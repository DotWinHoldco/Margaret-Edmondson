-- Authored by DotWin. Accept both Stripe-hosted Checkout URL formats for live sessions.
alter table public.studio_bf_offer
  drop constraint studio_bf_offer_annual_checkout_check,
  drop constraint studio_bf_offer_two_year_checkout_check,
  add constraint studio_bf_offer_annual_checkout_check check (
    annual_checkout ~ '^https://checkout[.]stripe[.]com/[cg]/pay/cs_live_[A-Za-z0-9]+([?#][^[:space:]]*)?$'
  ),
  add constraint studio_bf_offer_two_year_checkout_check check (
    two_year_checkout ~ '^https://checkout[.]stripe[.]com/[cg]/pay/cs_live_[A-Za-z0-9]+([?#][^[:space:]]*)?$'
  );
