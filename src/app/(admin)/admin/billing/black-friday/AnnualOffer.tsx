import { createElement, type ReactNode } from 'react'
import { deadline, deadlineLabel, dollars, monthlyCents, plans, type CheckoutLinks, type PlanId } from './offer'
import styles from './offer.module.css'

/** Show the savings first and let Margaret explicitly choose how to pay for each plan. */
export default function AnnualOffer({ artworkSrc, links = {}, actions, receipt, reviewerPreview = false }: { artworkSrc: string; links?: CheckoutLinks; actions?: (id: PlanId) => ReactNode; receipt?: ReactNode; reviewerPreview?: boolean }) {
  return (
    <article className={styles.offer} data-studio-offer="">
      <header className={styles.masthead}>
        <div className={styles.wordmark}>ArtByME <span>Studio billing</span></div>
        <span className={styles.preview}>{reviewerPreview ? 'Billing reviewer preview' : actions ? 'Private studio offer' : 'Private preview'}</span>
      </header>
      <div className={styles.spread}>
        <figure className={styles.art}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={artworkSrc} alt="Margaret’s palette-knife painting of a cow wearing a crown of sunflowers" width="850" height="850" />
          <figcaption><cite>Flower Power</cite><span>Margaret Edmondson · Acrylic on canvas</span></figcaption>
        </figure>
        <section className={styles.letter} aria-labelledby="offer-title">
          <h1 id="offer-title">Cyber Monday for ArtByME</h1>
          <p className={styles.intro}>{reviewerPreview ? 'You can preview both checkout options here. Margaret can check out from her account.' : 'Margaret, your hosting and consulting normally cost $97 a month. Choose how long you’d like to cover.'}</p>
          {!receipt && <div className={styles.clockBand}>
            <span>Offer ends <strong>{deadlineLabel}</strong></span>
            {createElement('studio-offer-clock', {
              role: 'timer', 'aria-live': 'off', 'aria-label': 'Time left in the Cyber Monday offer',
              'data-deadline': deadline,
            }, 'November 30')}
          </div>}
          {!receipt && <aside className={styles.klarnaBand}>
            <strong>Klarna Buy Now, Pay Later</strong>
            <p>Choose Klarna at Stripe Checkout to spread out the cost and keep your free months. Depending on the plan you qualify for, your payment could be under $97 a month. Klarna shows your payment schedule and any interest before you pay.</p>
          </aside>}
          {receipt || <div className={styles.choices}>
            {(Object.keys(plans) as PlanId[]).map(id => {
              const plan = plans[id]
              const regular = plan.months * monthlyCents
              const annual = id === 'annual'
              const checkout = links[id]
              return <section key={id} className={styles.choice} aria-labelledby={'plan-' + id}>
                <div className={styles.row}><span>{annual ? 'Annual subscription' : 'Two-year package'}</span><strong>Save {dollars(regular - plan.price)}</strong></div>
                <h2 id={'plan-' + id}>{annual ? 'Get 3 months free' : 'Get the second year free'}</h2>
                <div className={styles.purchase}>
                  <div>
                    <div className={styles.price}><strong>{dollars(plan.price)}</strong><s aria-label={'Regular price ' + dollars(regular)}>{dollars(regular)}</s></div>
                    <p className={styles.value}>{annual ? '$72.75' : '$48.50'}/month averaged over {plan.months} months.</p>
                    <p className={styles.terms}>{annual ? 'Pay for 9 months, get 12. Renews at $873 per year unless canceled.' : 'Pay for 12 months, get 24. No automatic renewal.'}</p>
                  </div>
                  <div className={styles.actions} data-offer-actions="">
                    {actions ? actions(id) : <>{checkout?.card && <a className={styles.cardButton} href={checkout.card} aria-label={'Pay ' + dollars(plan.price) + ' by card'}>Pay by card</a>}
                    {checkout?.klarna && <a className={styles.klarnaOption} href={checkout.klarna} aria-label={'Choose Klarna for the ' + plan.title.toLowerCase() + ' offer'}>Klarna available</a>}
                    {!checkout?.card && !checkout?.klarna && <span>Test checkout unavailable</span>}</>}
                  </div>
                </div>
              </section>
            })}
          </div>}
          <p className={styles.footer}>{actions ? 'Your current paid month is included in full.' : 'Secure checkout hosted by Stripe. This preview uses test payments.'}</p>
        </section>
      </div>
    </article>
  )
}
