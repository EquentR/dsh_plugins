/**
 * Certificate fingerprinting, in one place.
 *
 * Two modules need the same SHA-256 over a PEM's DER bytes — the account record
 * (to show and pin a certificate) and the transport (to compare what a server
 * presented). Keeping one implementation means the two can never disagree about
 * what "the fingerprint of this certificate" means.
 */

import { createHash } from 'node:crypto'

/** Strip PEM armour and whitespace, leaving base64 DER. */
export function certificateBody(pem) {
  return String(pem)
    .replace(/-----BEGIN CERTIFICATE-----/gu, '')
    .replace(/-----END CERTIFICATE-----/gu, '')
    .replace(/\s+/gu, '')
}

/** SHA-256 over the DER bytes, lowercase hex. */
export function certificateFingerprint(pem) {
  return createHash('sha256').update(Buffer.from(certificateBody(pem), 'base64')).digest('hex')
}
