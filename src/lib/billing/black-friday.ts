import type { PlanId } from '@/app/(admin)/admin/billing/black-friday/offer'

export const offerPath = '/admin/billing/black-friday'
export const deadline = '2026-11-28T00:00:00-06:00'
export type OfferState = {
  role: 'recipient' | 'reviewer'
  open: boolean
  last4: string
  annualTerms: string
  twoYearTerms: string
  serviceStart: string
  checkoutReady: Record<PlanId, boolean>
  selection: null | { plan: PlanId; channel: 'signature' | 'checkout'; name: string | null; terms: string; at: string }
  checkoutUrl: string | null
}

/** Read the private invitation in the current user's database session. */
export async function readOffer(db: Awaited<ReturnType<typeof import('@/lib/supabase/server').createClient>>) {
  const { data, error } = await db.rpc('studio_bf_action', { p_action: 'view' })
  if (error && error.code !== '42501') throw new Error('Offer unavailable')
  return data as OfferState | null
}

/** Accept Stripe's current and legacy hosted pages and keep their session fragments intact. */
export function liveOfferCheckoutUrl(value: unknown): string {
  if (typeof value !== 'string' || !/^https:\/\/checkout\.stripe\.com\/[cg]\/pay\/cs_live_[A-Za-z0-9]+(?:[?#]\S*)?$/.test(value)) {
    throw new Error('Please refresh to reopen Stripe Checkout.')
  }
  return value
}
