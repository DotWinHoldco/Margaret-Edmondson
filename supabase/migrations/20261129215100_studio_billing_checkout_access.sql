CREATE OR REPLACE FUNCTION public.studio_bf_action(p_action text DEFAULT 'view'::text, p_plan text DEFAULT NULL::text, p_name text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  uid uuid := auth.uid();
  o public.studio_bf_offer%rowtype;
  a public.studio_bf_acceptance%rowtype;
  customer_view boolean;
  renewal text; annual_terms text; two_year_terms text; saved_terms text; checkout text;
  open_now boolean;
begin
  if uid is null or not exists(select 1 from public.profiles where id=uid and role in ('admin','artist'))
    then raise exception 'unauthorized' using errcode='42501'; end if;
  -- Serialize the two payment paths before a checkout URL can be disclosed.
  select * into o from public.studio_bf_offer where campaign='studio-2026' and uid in (recipient,reviewer) for update;
  if not found then raise exception 'unauthorized' using errcode='42501'; end if;
  customer_view := uid = o.recipient;
  open_now := clock_timestamp() < o.deadline;
  renewal := to_char(o.service_start + interval '1 year','FMMonth FMDD, YYYY');
  annual_terms := format('I authorize DOT WIN to charge $873 once to my card ending in %s and replace my $97 monthly billing with annual billing. My prepaid year starts %s. My subscription renews at $873 each year beginning %s unless I cancel before renewal.',o.last4,to_char(o.service_start,'FMMonth FMDD, YYYY'),renewal);
  two_year_terms := format('I authorize DOT WIN to charge $1,164 once to my card ending in %s and stop my $97 monthly billing. My prepaid two years start %s and run through %s. This package does not renew automatically.',o.last4,to_char(o.service_start,'FMMonth FMDD, YYYY'),to_char(o.service_start + interval '2 years' - interval '1 day','FMMonth FMDD, YYYY'));
  select * into a from public.studio_bf_acceptance where campaign=o.campaign;
  if p_action is null or p_action not in ('view','signature','checkout') then raise exception 'invalid_request'; end if;
  if p_action <> 'view' then
    if not customer_view and p_action <> 'checkout' then raise exception 'unauthorized' using errcode='42501'; end if;
    if p_plan is null or p_plan not in ('annual','twoYear') then raise exception 'invalid_request'; end if;
    if a.campaign is not null and (a.plan<>p_plan or a.channel<>p_action) then raise exception 'already_selected'; end if;
    if not open_now and (a.campaign is null or p_action='checkout') then raise exception 'offer_ended'; end if;
    if p_action='signature' and (p_name is null or char_length(btrim(p_name)) not between 2 and 100 or p_name ~ '[[:cntrl:]]' or btrim(p_name) !~ '[[:alpha:]]') then raise exception 'invalid_name'; end if;
    if p_action='checkout' then
      checkout := case p_plan when 'annual' then o.annual_checkout else o.two_year_checkout end;
      if checkout is null then raise exception 'checkout_unavailable'; end if;
    end if;
    -- Opening checkout from the billing account must not select a plan for the recipient.
    if customer_view and a.campaign is null then
      saved_terms := case when p_action='signature' then case p_plan when 'annual' then annual_terms else two_year_terms end
        else 'Stripe Checkout opened. Verify successful payment in Stripe before updating billing. No saved-card charge authorized.' end;
      insert into public.studio_bf_acceptance(campaign,actor,plan,channel,signed_name,terms,amount_cents)
        values(o.campaign,uid,p_plan,p_action,case when p_action='signature' then btrim(p_name) end,saved_terms,case p_plan when 'annual' then 87300 else 116400 end)
        returning * into a;
    end if;
  end if;
  return jsonb_build_object('role',case when customer_view then 'recipient' else 'reviewer' end,
    'open',open_now,'last4',o.last4,'annualTerms',annual_terms,'twoYearTerms',two_year_terms,
    'serviceStart',o.service_start,'checkoutReady', jsonb_build_object('annual',o.annual_checkout is not null,'twoYear',o.two_year_checkout is not null),
    'selection', case when a.campaign is null then null else jsonb_build_object('plan',a.plan,'channel',a.channel,'name',a.signed_name,'terms',a.terms,'at',a.recorded_at) end,
    'checkoutUrl',checkout);
end $function$
;
