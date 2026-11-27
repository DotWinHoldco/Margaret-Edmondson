// Authored by DotWin. Render the same offer component for the hosted and downloadable previews.
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import ts from 'typescript'

const localRequire = createRequire(import.meta.url)
const offerDir = path.resolve('src/app/(admin)/admin/billing/black-friday')
const artDir = path.resolve('public/margaret-edmondson')
const out = path.resolve('out/hosted-black-friday')
fs.mkdirSync(out, { recursive: true })

for (const extension of ['.tsx', '.ts']) {
  localRequire.extensions[extension] = (module, file) => {
    const compiled = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    })
    module._compile(compiled.outputText, file)
  }
}
localRequire.extensions['.css'] = module => {
  module.exports = { __esModule: true, default: new Proxy({}, { get: (_, name) => name }) }
}
const AnnualOffer = localRequire(path.join(offerDir, 'AnnualOffer.tsx')).default
const { plans, testPaymentLink } = localRequire(path.join(offerDir, 'offer.ts'))
const css = fs.readFileSync(path.join(offerDir, 'offer.module.css'), 'utf8')
const clock = fs.readFileSync(path.join(artDir, 'offer-countdown.js'), 'utf8')
const art = fs.readFileSync(path.join(artDir, 'flower-power-offer.webp'))

function page(artworkSrc, links, script) {
  const offer = renderToStaticMarkup(createElement(AnnualOffer, { artworkSrc, links }))
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>Margaret’s Black Friday studio plans | ArtByME</title>
<style>*{box-sizing:border-box}html{color-scheme:light}body{margin:0;background:#f5f5eb}main{max-width:85rem;margin:auto;padding:clamp(1rem,4vw,4rem)}${css}</style>
</head><body><main>${offer}</main>${script}</body></html>`
}
const placeholders = {
  annual: { card: 'ANNUAL_CARD', klarna: 'ANNUAL_KLARNA' },
  twoYear: { card: 'TWO_YEAR_CARD', klarna: 'TWO_YEAR_KLARNA' },
}
fs.writeFileSync(path.join(out, 'offer.html'), page('/flower-power.webp', placeholders, '<script defer src="/offer-countdown.js"></script>'))
fs.writeFileSync(path.join(out, 'plans.json'), JSON.stringify(plans))
fs.writeFileSync(path.join(out, 'flower-power.webp'), art)
fs.writeFileSync(path.join(out, 'offer-countdown.js'), clock)
fs.copyFileSync('scripts/black-friday/hosted-preview.mjs', path.join(out, 'hosted-preview.mjs'))
fs.writeFileSync(path.join(out, 'vercel.json'), JSON.stringify({
  framework: null, buildCommand: 'node hosted-preview.mjs', installCommand: '', outputDirectory: 'dist',
  headers: [{ source: '/(.*)', headers: [
    { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
    { key: 'Referrer-Policy', value: 'no-referrer' },
    { key: 'Content-Security-Policy', value: "default-src 'none'; img-src 'self'; script-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'" },
  ] }],
}))
const verified = localRequire(path.join(offerDir, 'test-links.json'))
if (Object.keys(plans).every(id => ['card', 'klarna'].every(key => testPaymentLink(verified[id]?.[key])))) {
  fs.writeFileSync(path.resolve('out/Margaret-Black-Friday.html'), page('data:image/webp;base64,' + art.toString('base64'), verified, '<script>' + clock + '</script>'))
}
