// Authored by DotWin. Runs in the merchant's protected Vercel preview build.
import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

const merchant = 'acct_16MmbWFxRFHpHEHf'
const campaign = 'artbyme-bf-2026'

/** Build a new, reusable test link or recover the exact link registered on this price. */
async function getPlanLinks(api, id, plan) {
  const lookup = campaign + '-' + id
  const prices = await api('prices?lookup_keys[]=' + lookup + '&active=true')
  const recurring = id === 'annual'
  let price = prices.data[0]
  if (!price) {
    const fields = {
      currency: 'usd', unit_amount: String(plan.price), lookup_key: lookup,
      'product_data[name]': 'ArtByME hosting and website consulting · ' + plan.title,
      'metadata[offer]': lookup,
    }
    if (recurring) fields['recurring[interval]'] = 'year'
    price = await api('prices', fields, lookup + '-price')
  }
  if (price.livemode !== false || !price.active || price.currency !== 'usd' || price.unit_amount !== plan.price ||
      price.metadata.offer !== lookup || (recurring
        ? price.recurring?.interval !== 'year' || price.recurring.interval_count !== 1
        : price.type !== 'one_time')) throw new Error('Unexpected Stripe price for ' + id)

  const legacyMethod = recurring ? 'card' : 'klarna'
  return {
    card: await getMethodLink(api, price, lookup, 'card', legacyMethod),
    klarna: await getMethodLink(api, price, lookup, 'klarna', legacyMethod),
  }
}

async function getMethodLink(api, price, lookup, method, legacyMethod) {
  const key = 'preview_' + method
  const previous = price.metadata[key] || (method === legacyMethod && price.metadata.preview_link)
  const fields = {
    'line_items[0][price]': price.id, 'line_items[0][quantity]': '1',
    'payment_method_types[0]': method, 'metadata[offer]': lookup,
    'after_completion[type]': 'hosted_confirmation',
    'after_completion[hosted_confirmation][custom_message]': 'Test checkout complete. Your ArtByME billing has not changed.',
  }
  const link = previous ? await api('payment_links/' + encodeURIComponent(previous))
    : await api('payment_links', fields, lookup + '-link-' + method + '-' + price.id)
  if (link.livemode !== false || !link.active || !/^https:\/\/buy\.stripe\.com\/test_[A-Za-z0-9]+$/.test(link.url) ||
      link.metadata.offer !== lookup || link.payment_method_types?.length !== 1 || link.payment_method_types[0] !== method)
    throw new Error('Unexpected Stripe checkout for ' + lookup + ' / ' + method)
  const items = await api('payment_links/' + encodeURIComponent(link.id) + '/line_items?limit=2')
  if (items.data.length !== 1 || items.data[0].quantity !== 1 || items.data[0].price?.id !== price.id) {
    throw new Error('Unexpected Stripe line items for ' + lookup)
  }
  if (!previous) await api('prices/' + encodeURIComponent(price.id), { ['metadata[' + key + ']']: link.id }, lookup + '-save-' + link.id)
  return link.url
}

/** Provision only in the named merchant's test environment, then verify every checkout. */
export async function provisionPreview(plans, env, fetcher = fetch) {
  if (env.VERCEL_ENV !== 'preview' || !env.STRIPE_TEST_SECRET_KEY?.startsWith('sk_test_')) {
    throw new Error('The merchant preview requires its Stripe test key.')
  }
  async function api(path, fields, nonce) {
    const headers = { Authorization: 'Bearer ' + env.STRIPE_TEST_SECRET_KEY }
    if (nonce) headers['Idempotency-Key'] = nonce
    const res = await fetcher('https://api.stripe.com/v1/' + path, {
      method: fields ? 'POST' : 'GET', headers, body: fields ? new URLSearchParams(fields) : undefined,
      redirect: 'error', signal: AbortSignal.timeout(15000),
    })
    const data = await res.json()
    if (!res.ok) throw new Error('Stripe ' + path.split('?')[0] + ' (' + res.status + '): ' + (data.error?.message ?? 'request failed'))
    return data
  }
  if ((await api('account')).id !== merchant) throw new Error('This test key does not belong to the DOT WIN main merchant.')
  const annual = await getPlanLinks(api, 'annual', plans.annual)
  const twoYear = await getPlanLinks(api, 'twoYear', plans.twoYear)
  return { annual, twoYear }
}

async function build() {
  const plans = JSON.parse(await readFile('plans.json', 'utf8'))
  const links = await provisionPreview(plans, process.env)
  const template = await readFile('offer.html', 'utf8')
  let html = template
  for (const [id, prefix] of [['annual', 'ANNUAL'], ['twoYear', 'TWO_YEAR']]) {
    for (const method of ['card', 'klarna']) {
      const placeholder = 'href="' + prefix + '_' + method.toUpperCase() + '"'
      if (html.split(placeholder).length !== 2) throw new Error('Missing or duplicate checkout action: ' + placeholder)
      html = html.replace(placeholder, 'href="' + links[id][method] + '"')
    }
  }
  await mkdir('dist', { recursive: true })
  await writeFile('dist/index.html', html)
  await writeFile('dist/test-links.json', JSON.stringify(links))
  await copyFile('offer-countdown.js', 'dist/offer-countdown.js')
  await copyFile('flower-power.webp', 'dist/flower-power.webp')
  console.log('Verified DOT WIN test checkouts ' + JSON.stringify(links))
  await writeFile('dist/robots.txt', 'User-agent: *\nDisallow: /\n')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await build()
