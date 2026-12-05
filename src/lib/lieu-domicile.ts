import { ADRESSE_CLUB, destinationItineraire } from '@/lib/gymnases'
import { getCachedLieuDomicile } from '@/lib/public-data'

export { ADRESSE_CLUB }

/**
 * Lieu où le club reçoit le plus souvent, d'après les matchs à domicile
 * synchronisés depuis FFHANDBALL. Mis en cache 24 h (invalidation sur matchs).
 * Sans donnée exploitable : `null`.
 */
export async function getLieuDomicile(): Promise<string | null> {
  return getCachedLieuDomicile()
}

/** Lien Google Maps vers le lieu : adresse du gymnase si elle est connue, sinon le lieu à Aix-les-Bains */
export function lienItineraire(lieu: string) {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destinationItineraire(lieu))}`
}
