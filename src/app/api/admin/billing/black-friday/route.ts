import { deadlineLabel } from '@/app/(admin)/admin/billing/black-friday/offer'
import { z } from 'zod'
import { requireAdmin } from '@/lib/auth/require-admin'

const plan = z.enum(['annual', 'twoYear'])
const requestSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('signature'), plan, name: z.string().trim().min(2).max(100).regex(/\p{L}/u) }).strict(),
  z.object({ action: z.literal('checkout'), plan }).strict(),
])
const headers = { 'Cache-Control': 'private, no-store', Vary: 'Cookie' }

/** Record one choice for this signed-in recipient. A signature never initiates a payment. */
export async function POST(request: Request) {
  const auth = await requireAdmin()
  if (!auth.ok) return auth.response
  if (request.headers.get('origin') !== new URL(request.url).origin || !request.headers.get('content-type')?.startsWith('application/json')) {
    return Response.json({ error: 'Please reopen the offer and try again.' }, { status: 403, headers })
  }
  const parsed = requestSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return Response.json({ error: 'Enter your full name and select an offer.' }, { status: 400, headers })
  const input = parsed.data
  const { data, error } = await auth.supabase.rpc('studio_bf_action', {
    p_action: input.action, p_plan: input.plan, p_name: input.action === 'signature' ? input.name : null,
  })
  if (!error) return Response.json(data, { headers })
  const messages: Record<string, string> = {
    already_selected: 'You already chose an offer. Refresh to see your selection.',
    offer_ended: 'This offer ended on ' + deadlineLabel + '.',
    invalid_name: 'Please type your full name.',
    checkout_unavailable: 'Stripe Checkout is currently unavailable. You can still authorize your card on file.',
  }
  return Response.json({ error: messages[error.message] ?? 'We could not confirm your request. Refresh to check its status.' },
    { status: error.code === '42501' ? 403 : messages[error.message] ? 409 : 503, headers })
}
