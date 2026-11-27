// Authored by DotWin. The same clock runs on the admin page and both previews.
if (!customElements.get('studio-offer-clock')) {
  customElements.define('studio-offer-clock', class extends HTMLElement {
    connectedCallback() {
      const display = this.shadowRoot || this.attachShadow({ mode: 'open' })
      const deadline = Date.parse(this.dataset.deadline)
      const tick = () => {
        const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000))
        if (!seconds) {
          display.textContent = 'Offer ended'
          this.closest('[data-studio-offer]')?.setAttribute('data-expired', '')
          return
        }
        const pad = number => String(number).padStart(2, '0')
        display.textContent = pad(Math.floor(seconds / 3600)) + 'h ' + pad(Math.floor(seconds / 60) % 60) + 'm ' + pad(seconds % 60) + 's'
        this.timer = setTimeout(tick, Math.min(1000, deadline - Date.now()))
      }
      tick()
    }
    disconnectedCallback() { clearTimeout(this.timer) }
  })
}
