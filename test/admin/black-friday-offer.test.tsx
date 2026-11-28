// Authored by DotWin
import React from 'react'
import '../../public/margaret-edmondson/offer-countdown.js'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import AnnualOffer from '@/app/(admin)/admin/billing/black-friday/AnnualOffer'
import BlackFridayPage from '@/app/(admin)/admin/billing/black-friday/page'
import { plans, testPaymentLink } from '@/app/(admin)/admin/billing/black-friday/offer'
import LiveOffer from '@/app/(admin)/admin/billing/black-friday/LiveOffer'
import { fireEvent } from '@testing-library/react'
import { liveOfferCheckoutUrl, type OfferState } from '@/lib/billing/black-friday'
import { requireAdminPage } from '@/lib/auth/admin-page-guard'
import { provisionPreview } from '../../scripts/black-friday/hosted-preview.mjs'

vi.mock('@/lib/auth/admin-page-guard', () => ({ requireAdminPage: vi.fn() }))
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('404') } }))
const links = {
  annual: { card: 'https://buy.stripe.com/test_annualCard', klarna: 'https://buy.stripe.com/test_annualKlarna' },
  twoYear: { card: 'https://buy.stripe.com/test_twoYearCard', klarna: 'https://buy.stripe.com/test_twoYearKlarna' },
}
afterEach(() => { cleanup(); vi.useRealTimers(); vi.clearAllMocks(); vi.unstubAllEnvs() })

it('sends each plan straight to its own checkout and accurately states savings and renewal', () => {
  render(<AnnualOffer artworkSrc="/flower-power.webp" links={links} />)
  expect(screen.getByText('$873')).toBeTruthy()
  expect(screen.getByText('Save $291')).toBeTruthy()
  expect(screen.getByText('Save $1,164')).toBeTruthy()
  expect(screen.getByText('$2,328')).toBeTruthy()
  expect(screen.getByRole('heading', { name: 'THREE MONTHS FREE' })).toBeTruthy()
  expect(screen.getByRole('heading', { name: 'BUY ONE YEAR, GET A SECOND YEAR FREE' })).toBeTruthy()
  expect(screen.getByText('12 months. Renews at $873 yearly.')).toBeTruthy()
  expect(screen.getByText('One payment covers all 24 months.')).toBeTruthy()
  expect(screen.getAllByRole('link').map(link => link.getAttribute('href'))).toEqual([
    links.annual.card, links.annual.klarna, links.twoYear.card, links.twoYear.klarna,
  ])
  expect(screen.getAllByText('Pay by card')).toHaveLength(2)
  expect(screen.getAllByText('Klarna available')).toHaveLength(2)
  expect(screen.getByText('Flower Power')).toBeTruthy()
})

it('counts down to the 5 p.m. on Cyber Monday in Chicago, then closes the offer', () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-11-30T22:59:58.400Z'))
  render(<AnnualOffer artworkSrc="/flower-power.webp" links={links} />)
  const clock = screen.getByRole('timer')
  expect(clock.shadowRoot?.textContent).toBe('00h 00m 02s')
  vi.advanceTimersByTime(1000)
  expect(clock.shadowRoot?.textContent).toBe('00h 00m 01s')
  vi.advanceTimersByTime(600)
  expect(clock.shadowRoot?.textContent).toBe('Offer ended')
  expect(screen.getByRole('article').hasAttribute('data-expired')).toBe(true)
})

const initial: OfferState = {
  last4:'1234', open:true, role:'recipient', serviceStart:'2026-12-14', annualTerms:'Authorize $873 and annual renewal.', twoYearTerms:'Authorize $1,164 once.',
  checkoutUrl:null, selection:null, checkoutReady:{annual:true,twoYear:true},
}

it('preserves both live Stripe checkout formats and their session fragments', () => {
  for (const family of ['g','c']) {
    const hosted = 'https://checkout.stripe.com/' + family + '/pay/cs_live_fixture#checkoutDetails'
    expect(liveOfferCheckoutUrl(hosted)).toBe(hosted)
  }
  expect(() => liveOfferCheckoutUrl('https://checkout.stripe.com.invalid/g/pay/cs_live_fixture')).toThrow()
  expect(() => liveOfferCheckoutUrl('https://checkout.stripe.com/g/pay/cs_test_fixture')).toThrow()
})

it('opens an agreement without submitting a payment, then records an affirmative signature', async () => {
  vi.spyOn(Date,'now').mockReturnValue(Date.parse('2026-11-27T18:00:00Z'))
  const fetcher = vi.fn().mockResolvedValue(Response.json({...initial, selection:{plan:'annual',channel:'signature',name:'Sample Signer',terms:initial.annualTerms,at:'2026-11-27T18:00:00Z'}}))
  vi.stubGlobal('fetch',fetcher)
  try {
    render(<LiveOffer initial={initial} />)
    fireEvent.click(screen.getAllByRole('button',{name:/take the cyber monday offer/i})[0])
    expect(fetcher).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Type your full name to sign'),{target:{value:'Sample Signer'}})
    fireEvent.click(screen.getByText('Sign & authorize $873'))
    expect(await screen.findByText('Signed and reserved')).toBeTruthy()
    expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual({action:'signature',plan:'annual',name:'Sample Signer'})
  } finally { vi.unstubAllGlobals(); vi.restoreAllMocks() }
})

it('lets the reviewer preview both buttons for each plan without submitting a billing request', () => {
  vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-11-27T18:00:00Z'))
  const fetcher = vi.fn()
  vi.stubGlobal('fetch', fetcher)
  try {
    render(<LiveOffer initial={{ ...initial, role: 'reviewer' }} />)
    expect(screen.getByRole('status').textContent).toContain('extended your offer')
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss extension notice' }))
    expect(screen.queryByRole('status')).toBeNull()
    const signatures = screen.getAllByRole('button', { name: /take the cyber monday offer/i })
    const checkouts = screen.getAllByRole('button', { name: /pay with a different card or klarna/i })
    expect(signatures).toHaveLength(2)
    expect(checkouts).toHaveLength(2)
    for (const [index, amount] of ['$873', '$1,164'].entries()) {
      fireEvent.click(signatures[index])
      const authorize = screen.getByRole('button', { name: 'Sign & authorize ' + amount }) as HTMLButtonElement
      expect(authorize.disabled).toBe(true)
      expect((screen.getByLabelText('Type your full name to sign') as HTMLInputElement).disabled).toBe(true)
      fireEvent.click(screen.getByRole('button', { name: 'Back to offers' }))
      fireEvent.click(checkouts[index])
      expect(screen.getByRole('dialog', { name: 'Stripe Checkout' }).textContent).toContain(amount)
      fireEvent.click(screen.getByRole('button', { name: 'Close preview' }))
    }
    expect(fetcher).not.toHaveBeenCalled()
  } finally { vi.unstubAllGlobals(); vi.restoreAllMocks() }
})

it('requires the signed-in recipient or assigned reviewer even on the published page', async () => {
  const rpc = vi.fn().mockResolvedValueOnce({data:null,error:{code:'42501'}}).mockResolvedValueOnce({data:initial,error:null})
  vi.mocked(requireAdminPage).mockResolvedValue({supabase:{rpc}} as unknown as Awaited<ReturnType<typeof requireAdminPage>>)
  await expect(BlackFridayPage()).rejects.toThrow('404')
  await BlackFridayPage()
  expect(requireAdminPage).toHaveBeenCalledTimes(2)
  expect(testPaymentLink(links.annual.card)).toBe(links.annual.card)
  expect(testPaymentLink('https://buy.stripe.com/live123')).toBeFalsy()
  expect(testPaymentLink('https://buy.stripe.com.invalid/test_no')).toBeFalsy()
})

it('rejects live credentials and stops before any price write on a different merchant', async () => {
  const fetcher = vi.fn().mockResolvedValue(Response.json({ id: 'other' }))
  await expect(provisionPreview(plans,{ VERCEL_ENV:'preview', STRIPE_TEST_SECRET_KEY:'sk_live_fixture' },fetcher)).rejects.toThrow()
  expect(fetcher).not.toHaveBeenCalled()
  await expect(provisionPreview(plans,{ VERCEL_ENV:'preview', STRIPE_TEST_SECRET_KEY:'sk_test_fixture' },fetcher)).rejects.toThrow('main merchant')
  expect(fetcher).toHaveBeenCalledTimes(1)
})

it('provisions both payment choices for each price, and reuses new and legacy links on retry', async () => {
  const prices = new Map()
  const paymentLinks = new Map()
  const fetcher = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = input instanceof Request ? input.url : String(input)
    const path = new URL(url).pathname.replace('/v1/', '')
    const body = init.body as URLSearchParams | undefined
    let data
    if (path === 'account') data = { id: 'acct_16MmbWFxRFHpHEHf' }
    else if (path === 'prices' && !body) {
      const found = prices.get(new URL(url).searchParams.get('lookup_keys[]'))
      data = { data: found ? [found] : [] }
    } else if (path === 'prices' && body) {
      const id = body.get('lookup_key')
      const interval = body.get('recurring[interval]')
      data = { id, type: interval ? 'recurring' : 'one_time', active:true, livemode:false, currency:'usd', unit_amount:Number(body.get('unit_amount')),
        metadata:{offer:id}, recurring: interval ? { interval, interval_count:1 } : null }
      prices.set(id,data)
    } else if (path === 'payment_links' && body) {
      const price = String(body.get('line_items[0][price]'))
      const method = body.get('payment_method_types[0]') as 'card' | 'klarna'
      const id = price + '-' + method
      data = { id, price, url: links[price.endsWith('annual') ? 'annual' : 'twoYear'][method],
        metadata: { offer: price }, active: true, livemode: false, payment_method_types: [method] }
      paymentLinks.set(id, data)
    } else if (path.endsWith('/line_items')) {
      data = { data: [{ quantity: 1, price: { id: paymentLinks.get(path.split('/')[1]).price } }] }
    } else if (path.startsWith('prices/') && body) {
      data = prices.get(path.split('/')[1])
      for (const [key, value] of body) data.metadata[key.slice(9, -1)] = value
    } else data = paymentLinks.get(path.split('/')[1])
    return Response.json(data)
  })
  const env = { VERCEL_ENV:'preview', STRIPE_TEST_SECRET_KEY:'sk_test_fixture' }
  expect(await provisionPreview(plans,env,fetcher)).toEqual(links)
  expect(prices.get('artbyme-bf-2026-annual')).toMatchObject({unit_amount:87300,recurring:{interval:'year'}})
  expect(prices.get('artbyme-bf-2026-twoYear')).toMatchObject({unit_amount:116400,recurring:null})
  expect(paymentLinks.size).toBe(4)
  for (const [id, method] of [['annual', 'card'], ['twoYear', 'klarna']]) {
    const price = prices.get('artbyme-bf-2026-' + id)
    price.metadata.preview_link = price.metadata['preview_' + method]
    delete price.metadata['preview_' + method]
  }
  const before = fetcher.mock.calls.length
  expect(await provisionPreview(plans,env,fetcher)).toEqual(links)
  expect(fetcher.mock.calls.slice(before).every(call=>call[1]?.method==='GET')).toBe(true)
})
