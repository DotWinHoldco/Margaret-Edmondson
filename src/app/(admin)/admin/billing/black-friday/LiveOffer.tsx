'use client'

import { useState, useRef, useEffect } from 'react'
import { liveOfferCheckoutUrl, type OfferState } from '@/lib/billing/black-friday'
import AnnualOffer from './AnnualOffer'
import { deadline, deadlineLabel, plans, dollars, type PlanId } from './offer'
import styles from './offer.module.css'

/** Show the signed agreement and hosted alternatives on the same private offer. */
export default function LiveOffer({ initial }: { initial: OfferState }) {
  const [state, setState] = useState(initial)
  const [activeDialog, setActiveDialog] = useState<{ plan: PlanId; kind: 'signature' | 'checkout' } | null>(null)
  const plan = activeDialog?.plan
  const [name, setName] = useState('')
  const [showExtension, setShowExtension] = useState(true)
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
  useEffect(() => {
    if (!state.open || selection) return
    const timer = setTimeout(() => setShowExtension(false), 10000)
    return () => clearTimeout(timer)
  }, [state.open, selection])
  async function submit(action: 'signature' | 'checkout', id: PlanId) {
    if (reviewer || sending.current) return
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
      setActiveDialog(null)
      if (action === 'checkout') {
        window.location.assign(liveOfferCheckoutUrl(result.checkoutUrl))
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
  </section> : !state.open ? <section className={styles.receipt}><h2>Offer ended</h2><p>This offer closed on {deadlineLabel}.</p></section> : null

  return <>
    <AnnualOffer artworkSrc="/margaret-edmondson/flower-power-offer.webp" receipt={receipt} reviewerPreview={reviewer && !receipt} actions={id => <>
        <button type="button" className={styles.cardButton} disabled={busy} onClick={() => { setName(''); setError(''); setActiveDialog({ plan: id, kind: 'signature' }) }}>
          Take the Cyber Monday Offer<small>Use my card on file →</small>
        </button>
        {state.checkoutReady[id] && <button type="button" className={styles.klarnaOption} disabled={busy} onClick={() => reviewer ? setActiveDialog({ plan: id, kind: 'checkout' }) : submit('checkout', id)}>Pay with a different card or Klarna</button>}
      </>} />
    {showExtension && state.open && !selection && !plan && <aside className={styles.extensionToast} role="status">
      <span>We’ve extended your offer through Cyber Monday at 5 p.m. Central.</span>
      <button type="button" aria-label="Dismiss extension notice" onClick={() => setShowExtension(false)}>×</button>
    </aside>}
    {error && !plan && <p role="alert" className={styles.error}>{error}</p>}
    <dialog ref={dialog} className={styles.dialog} aria-labelledby="offer-dialog-title" onClose={() => setActiveDialog(null)} onCancel={event => { if (busy) event.preventDefault() }}>
      {plan && activeDialog?.kind === 'checkout' && <div className={styles.checkoutPreview}>
        <p className={styles.dialogKicker}>Billing reviewer preview</p>
        <h2 id="offer-dialog-title">Stripe Checkout</h2>
        <div className={styles.total}><span>{plans[plan].title}</span><strong>{dollars(plans[plan].price)}</strong></div>
        <p>Margaret’s button opens secure Stripe Checkout for this amount. She can pay with a different card or select Klarna to see her payment options.</p>
        <button type="button" className={styles.dismiss} onClick={() => setActiveDialog(null)}>Close preview</button>
      </div>}
      {plan && activeDialog?.kind === 'signature' && <form onSubmit={event => { event.preventDefault(); void submit('signature', plan) }}>
        <p className={styles.dialogKicker}>{reviewer ? 'Billing reviewer preview' : 'ArtByME · Billing authorization'}</p>
        <h2 id="offer-dialog-title">Reserve your {plan === 'annual' ? 'free three months' : 'free second year'}</h2>
        <div className={styles.total}><span>Authorized charge</span><strong>{dollars(plans[plan].price)}</strong></div>
        <p>{plan === 'annual' ? state.annualTerms : state.twoYearTerms}</p>
        <label htmlFor="offer-signature">Type your full name to sign</label>
        <input id="offer-signature" className={styles.signature} autoComplete="name" autoFocus={!reviewer} disabled={reviewer} required minLength={2} maxLength={100} value={name} onChange={event => setName(event.target.value)} />
        <p className={styles.fineprint}>{reviewer ? 'Only Margaret can sign this agreement from her account.' : 'Your typed name is your electronic signature. DotWin will process this charge manually.'}</p>
        {error && <p role="alert" className={styles.error}>{error}</p>}
        <button className={styles.cardButton} type="submit" disabled={reviewer || busy || name.trim().length < 2}>{busy ? 'Saving…' : 'Sign & authorize ' + dollars(plans[plan].price)}</button>
        <button type="button" className={styles.dismiss} disabled={busy} onClick={() => setActiveDialog(null)}>Back to offers</button>
      </form>}
    </dialog>
  </>
}
