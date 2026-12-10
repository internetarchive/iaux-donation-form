/**
 * Builds the analytics label for the DonationFlow `referrer` event from the
 * payment-context string (`ctx=<ctx>;uid=<userid>;ref=<url>`).
 *
 * The label keeps the ctx value and the ref's origin and path. The uid and the
 * ref's query string and fragment are left out.
 */
export function referrerAnalyticsLabel(referrer: string): string {
  const refMarker = ';ref=';
  const refIndex = referrer.indexOf(refMarker);
  const head = refIndex === -1 ? referrer : referrer.slice(0, refIndex);
  const rawRef = refIndex === -1 ? '' : referrer.slice(refIndex + refMarker.length);

  const ctx = head.split(';').find(part => part.startsWith('ctx='));

  const parts: string[] = [];
  if (ctx) parts.push(ctx);

  if (rawRef) {
    try {
      const url = new URL(rawRef);
      parts.push(`ref=${url.origin}${url.pathname}`);
    } catch {
      // not a parseable URL, so leave the ref out
    }
  }

  return parts.join(';');
}
