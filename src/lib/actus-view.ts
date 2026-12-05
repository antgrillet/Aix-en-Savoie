import { lireNumeroPage } from '@/lib/pagination'

/**
 * Vues filtrées/paginées de /actus.
 *
 * /actus reste une page statique (ISR). Les URL publiques `/actus?categorie=…`
 * et `/actus?page=…` sont réécrites par src/proxy.ts vers la route interne
 * statique `/actus-filtres/[vue]`, où `vue` encode la catégorie et la page.
 * Les URL, le contenu et le `noindex` des variantes restent identiques à
 * l'ancienne page dynamique, sans lire `searchParams` dans la page.
 */

export const ACTUS_PER_PAGE = 12

const MAX_CATEGORY_LENGTH = 100
const MAX_PAGE = 10_000

export interface ActusView {
  /** Catégorie active (jamais vide ni « TOUS »). */
  categorie?: string
  page: number
}

export const DEFAULT_ACTUS_VIEW: ActusView = { page: 1 }

/**
 * Lit les paramètres d'URL (`categorie`, `page`). Renvoie `null` quand la vue
 * est celle par défaut (toutes catégories, page 1) : la requête est alors
 * servie directement par /actus sans réécriture.
 */
export function parseActusSearchParams(searchParams: URLSearchParams): ActusView | null {
  const rawCategorie = searchParams.get('categorie') || undefined
  const categorie =
    rawCategorie && rawCategorie !== 'TOUS' && rawCategorie.length <= MAX_CATEGORY_LENGTH
      ? rawCategorie
      : undefined

  const page = lireNumeroPage(searchParams.get('page') ?? undefined)

  if (!categorie && page === 1) return null
  return categorie ? { categorie, page } : { page }
}

export function encodeActusView(view: ActusView): string {
  const payload = view.categorie ? { c: view.categorie, p: view.page } : { p: view.page }
  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
}

/** Décode un segment `vue` ; `null` si invalide ou si c'est la vue par défaut. */
export function decodeActusView(token: string): ActusView | null {
  if (!/^[A-Za-z0-9_-]{1,400}$/.test(token)) return null

  let payload: unknown
  try {
    payload = JSON.parse(Buffer.from(token, 'base64url').toString('utf8'))
  } catch {
    return null
  }

  if (payload === null || typeof payload !== 'object') return null
  const { c, p } = payload as { c?: unknown; p?: unknown }

  if (typeof p !== 'number' || !Number.isInteger(p) || p < 1 || p > MAX_PAGE) return null
  if (
    c !== undefined &&
    (typeof c !== 'string' || c.length === 0 || c === 'TOUS' || c.length > MAX_CATEGORY_LENGTH)
  ) {
    return null
  }
  if (c === undefined && p === 1) return null

  return c === undefined ? { page: p } : { categorie: c, page: p }
}

export function getActusCategoryFilter(view: ActusView): string | undefined {
  return view.categorie && view.categorie !== 'TOUS' ? view.categorie : undefined
}

/** Métadonnées identiques à l'ancienne page dynamique. */
export function getActusMetadataInput(view: ActusView) {
  const { categorie, page } = view
  const hasFilter = Boolean(categorie && categorie !== 'TOUS')
  const hasPagination = page > 1
  const titleParts = ['Actualités']
  if (hasFilter) titleParts.push(categorie as string)
  if (hasPagination) titleParts.push(`Page ${page}`)

  const queryParams = new URLSearchParams()
  if (hasFilter) queryParams.set('categorie', categorie as string)
  if (hasPagination) queryParams.set('page', page.toString())
  const queryString = queryParams.toString()

  return {
    title: titleParts.join(' - '),
    description: "Suivez toute l'actualité du HBC Aix-en-Savoie.",
    path: `/actus${queryString ? `?${queryString}` : ''}`,
    noindex: hasFilter || hasPagination,
  }
}
