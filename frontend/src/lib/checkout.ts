/**
 * Sends the browser to the payment provider's page. Only the app itself (mock checkout) or an
 * https address (Stripe) are followed, so a tampered response cannot redirect somewhere unsafe.
 */
export function goToCheckout(url: string) {
  const target = new URL(url, window.location.origin);
  if (target.origin === window.location.origin || target.protocol === 'https:') {
    window.location.assign(target.toString());
  }
}
