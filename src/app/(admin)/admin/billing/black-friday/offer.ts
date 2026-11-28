// Authored by DotWin
export const deadline = '2026-11-30T17:00:00-06:00'
export const deadlineLabel = 'Monday, November 30 at 5:00 p.m. Central'
export const monthlyCents = 9_700
export const plans = {
  annual: { months: 12, paidMonths: 9, price: monthlyCents * 9, title: 'One year' },
  twoYear: { months: 24, paidMonths: 12, price: monthlyCents * 12, title: 'Two years' },
} as const
export type PlanId = keyof typeof plans
export type CheckoutLinks = Partial<Record<PlanId, { card?: string; klarna?: string }>>

/** Display the whole-dollar US prices used for both offers. */
export const dollars = (cents: number) => '$' + (cents / 100).toLocaleString('en-US')

/** A private draft can only send a visitor to a Stripe-hosted test Payment Link. */
export function testPaymentLink(value?: string) {
  return value && /^https:\/\/buy\.stripe\.com\/test_[A-Za-z0-9]+$/.test(value) ? value : undefined
}
