// @vitest-environment node
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { expect, it } from 'vitest'

it('binds signatures and checkout to one invitee and makes the first selection immutable across retries', async () => {
  const db = new PGlite()
  const owner = '11111111-1111-4111-8111-111111111111'
  const reviewer = '22222222-2222-4222-8222-222222222222'
  const other = '33333333-3333-4333-8333-333333333333'
  try {
    await db.exec(`create role anon; create role authenticated; create schema auth;
      create table auth.users(id uuid primary key); create table public.profiles(id uuid primary key, role text);
      create function auth.uid() returns uuid language sql stable as $$select current_setting('test.uid',true)::uuid$$;
      create function public.test_clock() returns timestamptz language sql stable as $$select current_setting('test.now')::timestamptz$$;
      insert into auth.users values ('${owner}'),('${reviewer}'),('${other}'); insert into public.profiles select id,'admin' from auth.users;`)
    const migration = readFileSync('supabase/migrations/20261127171000_studio_black_friday_authorization.sql','utf8')
    await db.exec(migration.replaceAll('clock_timestamp()', 'public.test_clock()'))
    await db.exec(readFileSync('supabase/migrations/20261127215000_studio_hosted_checkout_paths.sql', 'utf8'))
    await db.query("insert into public.studio_bf_offer values('studio-2026',$1,$2,'1234','2026-12-14','2026-11-28 06:00Z','https://checkout.stripe.com/g/pay/cs_live_fixture#hosted',null)",[owner,reviewer])
    await db.exec("set role authenticated; set test.now='2026-11-28 05:59:59Z'")
    const act = async (id: string, action: string, plan: string|null = null, name: string|null = null) => {
      await db.query("select set_config('test.uid',$1,false)",[id])
      const r=await db.query<{result:{role:string;selection:{name:string;terms:string};checkoutUrl:string|null}}>('select public.studio_bf_action($1,$2,$3) result',[action,plan,name])
      return r.rows[0].result
    }
    await expect(db.query('select * from public.studio_bf_offer')).rejects.toThrow('permission denied')
    await expect(act(other,'view')).rejects.toThrow('unauthorized')
    await expect(act(reviewer,'signature','annual','Reviewer')).rejects.toThrow('unauthorized')
    expect((await act(reviewer,'view')).role).toBe('reviewer')
    expect((await act(owner,'view')).checkoutUrl).toBeNull()
    await expect(act(owner,'checkout','twoYear')).rejects.toThrow('checkout_unavailable')
    await expect(act(owner,'signature','annual',' ')).rejects.toThrow('invalid_name')
    await db.exec("set test.now='2026-11-28 06:00:00Z'")
    await expect(act(owner,'signature','annual','Sample Signer')).rejects.toThrow('offer_ended')
    await db.exec("set test.now='2026-11-28 05:59:59Z'")
    const signed=await act(owner,'signature','annual','Sample Signer')
    expect(signed.selection.terms).toContain('December 14, 2027')
    expect((await act(owner,'signature','annual','Different Name')).selection.name).toBe('Sample Signer')
    await expect(act(owner,'checkout','annual')).rejects.toThrow('already_selected')
    expect((await act(reviewer,'view')).selection).toEqual(signed.selection)
    await db.exec('reset role; delete from public.studio_bf_acceptance; set role authenticated')
    await db.exec('reset role')
    await db.exec(readFileSync('supabase/migrations/20261129203000_studio_checkout_only.sql', 'utf8'))
    await db.exec(readFileSync('supabase/migrations/20261129215100_studio_billing_checkout_access.sql','utf8').replaceAll('clock_timestamp()', 'public.test_clock()'))
    await db.exec('set role authenticated')
    await expect(act(other,'checkout','annual')).rejects.toThrow('unauthorized')
    expect((await act(reviewer,'checkout','annual')).checkoutUrl).toMatch(/checkout.stripe.com/)
    expect((await act(owner,'view')).selection).toBeNull()
    await expect(act(owner,'signature','annual','Sample Signer')).rejects.toThrow('studio_bf_new_acceptance_uses_checkout')
    expect((await act(owner,'checkout','annual')).checkoutUrl).toMatch(/checkout.stripe.com/)
    await expect(act(owner,'signature','annual','Sample Signer')).rejects.toThrow('already_selected')
  } finally { await db.close() }
}, 15000)
