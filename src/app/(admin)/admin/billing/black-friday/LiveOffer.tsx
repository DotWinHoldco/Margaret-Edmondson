'use client'

import { useState, useRef, useEffect } from 'react'
import { liveOfferCheckoutUrl, type OfferState } from '@/lib/billing/black-friday'
import AnnualOffer from './AnnualOffer'
import { deadline, deadlineLabel, plans, dollars, type PlanId } from './offer'
import styles from './offer.module.css'

/** Open the selected plan in Stripe. Reviewers can inspect the offer without selecting it. */
export default function LiveOffer({ initial }: { initial: OfferState }) {
  const [state, setState] = useState(initial)
  const [preview, setPreview] = useState<PlanId | null>(null)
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
    if (preview && state.open) dialog.current?.showModal()
    else dialog.current?.close()
  }, [preview, state.open])
  async function checkout(id: PlanId) {
    if (reviewer || sending.current) return
    sending.current = true
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/admin/billing/black-friday', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'checkout', plan: id }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Please refresh to check the status of your offer.')
      setState(result)
      window.location.assign(liveOfferCheckoutUrl(result.checkoutUrl))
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
      {state.open && !reviewer && <button type="button" className={styles.cardButton} disabled={busy} onClick={() => checkout(selection.plan)}>Return to Stripe Checkout</button>}
    </>}
  </section> : !state.open ? <section className={styles.receipt}><h2>Offer ended</h2><p>This offer closed on {deadlineLabel}.</p></section> : null

  return <>
    <AnnualOffer artworkSrc="/margaret-edmondson/flower-power-offer.webp" receipt={receipt} reviewerPreview={reviewer && !receipt} actions={id =>
      <button type="button" className={styles.cardButton} disabled={busy || !state.checkoutReady[id]}
        aria-label={`Check out with Stripe for ${plans[id].title.toLowerCase()}, ${dollars(plans[id].price)}`}
        onClick={() => reviewer ? setPreview(id) : void checkout(id)}>
        {state.checkoutReady[id] ? 'Check out with Stripe' : 'Checkout unavailable'}
      </button>} />
    {error && <p role="alert" className={styles.error}>{error}</p>}
    <dialog ref={dialog} className={styles.dialog} aria-labelledby="offer-dialog-title" onClose={() => setPreview(null)}>
      {preview && <div className={styles.checkoutPreview}>
        <p className={styles.dialogKicker}>Billing reviewer preview</p>
        <h2 id="offer-dialog-title">Stripe Checkout</h2>
        <div className={styles.total}><span>{plans[preview].title}</span><strong>{dollars(plans[preview].price)}</strong></div>
        <p>Margaret can pay by card or review her Klarna options in Stripe Checkout.</p>
        <button type="button" className={styles.dismiss} onClick={() => setPreview(null)}>Close preview</button>
      </div>}
    </dialog>
  </>
}
