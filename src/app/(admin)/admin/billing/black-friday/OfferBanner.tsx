import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { readOffer, offerPath } from '@/lib/billing/black-friday'

/** Show the offer to its recipient and the receipt to the assigned billing reviewer. */
export default async function OfferBanner() {
  const state = await readOffer(await createClient()).catch(() => null)
  if (!state || (!state.open && !state.selection)) return null
  return <aside aria-label="ArtByME Black Friday" className="mb-5 flex flex-wrap items-center justify-between gap-4 rounded-lg bg-[#204333] px-5 py-4 text-white">
    <div><strong className="text-lg">{state.selection ? 'Your Black Friday selection' : 'Three months free or a second year free'}</strong>
      <p className="text-sm text-[#f5e2ae]">{state.selection ? 'View the selection and billing details.' : 'Your private ArtByME offer ends tonight at midnight Central.'}</p></div>
    <Link href={offerPath} className="rounded bg-[#ffe3a2] px-4 py-2 font-semibold text-[#20382a]">{state.selection ? 'View selection' : 'View Black Friday offers'} →</Link>
  </aside>
}
