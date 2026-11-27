'use client'

import { useState, useRef, useEffect } from 'react'
import { deadline, type OfferState } from '@/lib/billing/black-friday'
import AnnualOffer from './AnnualOffer'
import { plans, dollars, type PlanId } from './offer'
import styles from './offer.module.css'

/** Show the signed agreement and hosted alternatives on the same private offer. */
export default function LiveOffer({ initial }: { initial: OfferState }) {
  const [state, setState] = useState(initial)
  const [plan, setPlan] = useState<PlanId | null>(null)
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const sending = useRef(false)
  const reviewer = state.role === 'reviewer'
  const selection = state.selection
  useEffect(() => {
    if (!state.open) return
    const timer = setTimeout(() => setState(current => ({ ...current, open: false })), Math.max(0, Date.parse(deadline) - Date.now()))
    return () => clearTimeout(timer)
  }, [state.open])
  useEffect(() => {
    if (plan && state.open) dialog.current?.showModal()
    else dialog.current?.close()
  }, [plan, state.open])
  async function submit(action: 'signature' | 'checkout', id: PlanId) {
    if (sending.current) return
    sending.current = true
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/admin/billing/black-friday', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(action === 'signature' ? { action, plan: id, name: name.trim() } : { action, plan: id }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Please refresh to check the status of your offer.')
      setState(result)
      setPlan(null)
      if (action === 'checkout') {
        const url = new URL(result.checkoutUrl)
        if (url.origin !== 'https://checkout.stripe.com' || !url.pathname.startsWith('/c/pay/cs_live_')) throw new Error('Please refresh to reopen Stripe Checkout.')
        window.location.assign(url.href)
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Please refresh to check your selection.')
    } finally { setBusy(false); sending.current = false }
  }
  const receipt = selection ? <section className={styles.receipt} aria-live="polite">
    <h2>{selection.channel === 'signature' ? 'Signed and reserved' : 'Stripe Checkout selected'}</h2>
    <p><strong>{plans[selection.plan].title} · {dollars(plans[selection.plan].price)}</strong></p>
    {selection.channel === 'signature' ? <>
      <p>Signed by <strong>{selection.name}</strong> on {new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Chicago' }).format(new Date(selection.at))} Central.</p>
      <p>{selection.terms}</p>
      <p>{reviewer ? 'Ready for manual processing. Check Stripe for any prior payment before charging the authorized amount and updating the existing subscription.' : 'Your offer is reserved. DotWin will process the authorized charge and update your subscription. You’re all set.'}</p>
    </> : <>
      <p>{reviewer ? 'Verify the completed payment in the main Stripe account before updating the subscription. Opening checkout does not authorize a separate charge.' : 'Stripe will send a receipt after successful payment. DotWin will apply the prepaid term to your subscription.'}</p>
      {state.open && !reviewer && <button type="button" className={styles.cardButton} disabled={busy} onClick={() => submit('checkout', selection.plan)}>Return to Stripe Checkout</button>}
    </>}
  </section> : !state.open ? <section className={styles.receipt}><h2>Offer ended</h2><p>This offer closed at midnight Central on November 27.</p></section> : null

  return <>
    <AnnualOffer artworkSrc="/margaret-edmondson/flower-power-offer.webp" receipt={receipt} actions={id =>
      reviewer ? <span>Awaiting Margaret’s selection</span> : <>
        <button type="button" className={styles.cardButton} disabled={busy} onClick={() => { setName(''); setError(''); setPlan(id) }}>
          Take the Black Friday Offer<small>Use my card on file →</small>
        </button>
        {state.checkoutReady[id] && <button type="button" className={styles.klarnaOption} disabled={busy} onClick={() => submit('checkout', id)}>Pay with a different card or Klarna</button>}
      </>} />
    {error && !plan && <p role="alert" className={styles.error}>{error}</p>}
    <dialog ref={dialog} className={styles.dialog} aria-labelledby="signature-title" onClose={() => setPlan(null)} onCancel={event => { if (busy) event.preventDefault() }}>
      {plan && <form onSubmit={event => { event.preventDefault(); void submit('signature', plan) }}>
        <p className={styles.dialogKicker}>ArtByME · Billing authorization</p>
        <h2 id="signature-title">Reserve your {plan === 'annual' ? 'free three months' : 'free second year'}</h2>
        <div className={styles.total}><span>Authorized charge</span><strong>{dollars(plans[plan].price)}</strong></div>
        <p>{plan === 'annual' ? state.annualTerms : state.twoYearTerms}</p>
        <label htmlFor="offer-signature">Type your full name to sign</label>
        <input id="offer-signature" className={styles.signature} autoComplete="name" autoFocus required minLength={2} maxLength={100} value={name} onChange={event => setName(event.target.value)} />
        <p className={styles.fineprint}>Your typed name is your electronic signature. DotWin will process this charge manually.</p>
        {error && <p role="alert" className={styles.error}>{error}</p>}
        <button className={styles.cardButton} type="submit" disabled={busy || name.trim().length < 2}>{busy ? 'Saving…' : 'Sign & authorize ' + dollars(plans[plan].price)}</button>
        <button type="button" className={styles.dismiss} disabled={busy} onClick={() => setPlan(null)}>Back to offers</button>
      </form>}
    </dialog>
  </>
}
