import { notFound } from 'next/navigation'
import { buildMetadata } from '@/lib/seo'
import { decodeActusView, getActusMetadataInput } from '@/lib/actus-view'
import { ActusListing } from '../../actus/actus-listing'

/**
 * Route interne des variantes de /actus (catégorie, pagination).
 * Les visiteurs gardent l'URL publique `/actus?categorie=…&page=…` : src/proxy.ts
 * la réécrit ici. Chaque variante est générée à la première visite puis mise en
 * cache ISR (24 h), invalidée à chaque écriture d'article.
 */
export const revalidate = 86400

interface ActusVariantPageProps {
  params: Promise<{ vue: string }>
}

export async function generateStaticParams() {
  return []
}

export async function generateMetadata({ params }: ActusVariantPageProps) {
  const { vue } = await params
  const view = decodeActusView(vue)
  if (!view) notFound()

  return buildMetadata(getActusMetadataInput(view))
}

export default async function ActusVariantPage({ params }: ActusVariantPageProps) {
  const { vue } = await params
  const view = decodeActusView(vue)
  if (!view) notFound()

  return <ActusListing view={view} />
}
