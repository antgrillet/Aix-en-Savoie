import { buildMetadata } from '@/lib/seo'
import { DEFAULT_ACTUS_VIEW, getActusMetadataInput } from '@/lib/actus-view'
import { ActusListing } from './actus-listing'

// Page statique (ISR) : invalidée à chaque écriture d'article. Filet de 24 h.
export const revalidate = 86400

export const metadata = buildMetadata(getActusMetadataInput(DEFAULT_ACTUS_VIEW))

export default function ActusPage() {
  return <ActusListing view={DEFAULT_ACTUS_VIEW} />
}
