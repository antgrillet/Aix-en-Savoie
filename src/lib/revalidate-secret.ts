import { createHash, timingSafeEqual } from 'node:crypto'

/**
 * Vérifie l'en-tête `Authorization: Bearer <secret>` contre REVALIDATE_SECRET.
 *
 * - Échec fermé : secret absent ou trop court côté serveur => refus.
 * - Comparaison à temps constant sur des empreintes de longueur fixe.
 * - Ne journalise jamais le secret ni l'en-tête reçu.
 */
export const MIN_REVALIDATE_SECRET_LENGTH = 32

export type RevalidateAuthResult = 'ok' | 'not-configured' | 'unauthorized'

function digest(value: string) {
  return createHash('sha256').update(value, 'utf8').digest()
}

export function checkRevalidateAuthorization(
  authorizationHeader: string | null,
  expectedSecret: string | undefined
): RevalidateAuthResult {
  if (!expectedSecret || expectedSecret.length < MIN_REVALIDATE_SECRET_LENGTH) {
    return 'not-configured'
  }

  const prefix = 'Bearer '
  if (!authorizationHeader || !authorizationHeader.startsWith(prefix)) {
    return 'unauthorized'
  }

  const provided = authorizationHeader.slice(prefix.length)
  return timingSafeEqual(digest(provided), digest(expectedSecret)) ? 'ok' : 'unauthorized'
}
