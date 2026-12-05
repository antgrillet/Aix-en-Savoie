import { revalidatePath, revalidateTag } from 'next/cache'

/**
 * Invalidation immédiate des données et pages publiques après une écriture.
 *
 * Chaque famille de données publiques porte un tag explicite dans le Data Cache
 * (`unstable_cache`, filet de 24 h). Toute écriture admin ou synchro expire les
 * tags concernés avec `{ expire: 0 }` et invalide les routes ISR impactées.
 */
export const CACHE_TAGS = {
  publicData: 'public-data',
  saison: 'saison',
  lieuDomicile: 'lieu-domicile',
  matchs: 'matchs',
  actus: 'actus',
  equipes: 'equipes',
  partenaires: 'partenaires',
  arbitrage: 'arbitrage',
  settings: 'settings',
} as const

export type CacheTag = (typeof CACHE_TAGS)[keyof typeof CACHE_TAGS]

type Slug = string | null | undefined

function expireTags(...tags: CacheTag[]) {
  for (const tag of new Set(tags)) {
    revalidateTag(tag, { expire: 0 })
  }
}

function revalidateLiteralPaths(prefix: string, slugs: Slug[]) {
  for (const slug of new Set(slugs.filter((slug): slug is string => Boolean(slug)))) {
    revalidatePath(`${prefix}/${slug}`)
  }
}

export function revalidateArticlesPublic(...slugs: Slug[]) {
  expireTags(CACHE_TAGS.actus)
  revalidatePath('/')
  revalidatePath('/actus')
  revalidatePath('/(public)/actus-filtres/[vue]', 'page')
  revalidatePath('/(public)/actus/[slug]', 'page')
  revalidateLiteralPaths('/actus', slugs)
  revalidatePath('/sitemap.xml')
}

export function revalidatePartenairesPublic(...slugs: Slug[]) {
  expireTags(CACHE_TAGS.partenaires)
  revalidatePath('/')
  revalidatePath('/partenaires')
  revalidatePath('/(public)/partenaires/[slug]', 'page')
  revalidateLiteralPaths('/partenaires', slugs)
  revalidatePath('/sitemap.xml')
}

export function revalidateEquipesPublic(...slugs: Slug[]) {
  expireTags(CACHE_TAGS.equipes)
  revalidatePath('/')
  revalidatePath('/equipes')
  revalidatePath('/(public)/equipes/[slug]', 'page')
  revalidateLiteralPaths('/equipes', slugs)
  revalidatePath('/(public)/actus/[slug]', 'page')
  revalidatePath('/arbitrage')
  revalidatePath('/sitemap.xml')
}

/** Matchs et classements : accueil, équipes, fiches équipe, contexte actus, arbitrage et lieu domicile. */
export function revalidateMatchsPublic(...equipeSlugs: Slug[]) {
  expireTags(CACHE_TAGS.matchs, CACHE_TAGS.lieuDomicile)
  revalidatePath('/')
  revalidatePath('/equipes')
  revalidatePath('/(public)/equipes/[slug]', 'page')
  revalidateLiteralPaths('/equipes', equipeSlugs)
  revalidatePath('/(public)/actus/[slug]', 'page')
  revalidatePath('/arbitrage')
  revalidatePath('/contact')
}

/** Réglages publics d'arbitrage (barème km). */
export function revalidateArbitragePublic() {
  expireTags(CACHE_TAGS.arbitrage, CACHE_TAGS.settings)
  revalidatePath('/arbitrage')
}

/** Saison affichée sur le site : impacte accueil, équipes et fiches équipe. */
export function revalidateSaisonPublic() {
  expireTags(CACHE_TAGS.saison, CACHE_TAGS.settings)
  revalidatePath('/', 'layout')
}

/** Images de fond réglées dans les paramètres. */
export function revalidateSettingsPublic(page?: string) {
  expireTags(CACHE_TAGS.settings)
  if (!page) {
    revalidatePath('/', 'layout')
    return
  }
  if (page === 'hero') {
    revalidatePath('/')
    return
  }
  if (page === 'legal') {
    revalidatePath('/mentions-legales')
    revalidatePath('/politique-confidentialite')
    return
  }
  if (page === 'actus') {
    revalidatePath('/actus')
    revalidatePath('/(public)/actus-filtres/[vue]', 'page')
    return
  }
  if (page === 'partenaires') {
    revalidatePath('/partenaires')
    revalidatePath('/(public)/partenaires/[slug]', 'page')
    return
  }
  revalidatePath(`/${page}`)
}

export function revalidateAllPublic() {
  expireTags(...Object.values(CACHE_TAGS))
  revalidatePath('/', 'layout')
}
