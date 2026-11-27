import type { Metadata } from 'next'
import Script from 'next/script'
import { notFound } from 'next/navigation'
import { requireAdminPage } from '@/lib/auth/admin-page-guard'
import { readOffer } from '@/lib/billing/black-friday'
import LiveOffer from './LiveOffer'

export const metadata: Metadata = { title: 'Your Black Friday studio offer', robots: { index: false, follow: false } }

/** Return the recipient's own offer or the authorized billing team's receipt. */
export default async function BlackFridayPage() {
  const { supabase } = await requireAdminPage()
  const state = await readOffer(supabase)
  if (!state) notFound()
  return <><Script src="/margaret-edmondson/offer-countdown.js" /><LiveOffer initial={state} /></>
}
