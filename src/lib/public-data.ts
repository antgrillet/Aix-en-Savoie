import { cache } from 'react'
import { unstable_cache } from 'next/cache'
import { prisma } from '@/lib/prisma'
import { parseWithDates, serializeWithDates } from '@/lib/cache-serialization'
import { CACHE_TAGS, type CacheTag } from '@/lib/public-revalidation'
import { ACTUS_PER_PAGE } from '@/lib/actus-view'
import { filtreDateSaison, lireSaison } from '@/lib/saisons'
import { gymnaseDuClub } from '@/lib/gymnases'
import {
  CLE_BAREME_KM,
  CLE_EMAIL_COMPTABLE,
  EMAIL_COMPTABLE_DEFAUT,
  lireBareme,
} from '@/lib/arbitrage'
import type { ReglagesArbitrage } from '@/lib/arbitrage-reglages'

/**
 * Lectures publiques mises en cache (Data Cache Next via `unstable_cache`).
 *
 * Toutes les données publiques portent des tags explicites et un filet de 24 h :
 * chaque écriture admin (et `/api/revalidate/matchs` après la synchro FFHANDBALL)
 * expire immédiatement les tags concernés avec `{ expire: 0 }`.
 *
 * Les requêtes liées aux matchs utilisent une borne temporelle stable à la
 * journée ou à la semaine : chaque page applique le filtre exact sur `now` au
 * rendu, sans jamais réveiller Neon à cause de l'horloge.
 */

const PUBLIC_CACHE_TTL_SECONDS = 86400

interface CachedQueryOptions {
  tags: CacheTag[]
  revalidate?: number
}

function cachedQuery<Args extends string[], Result>(
  name: string,
  options: CachedQueryOptions,
  query: (...args: Args) => Promise<Result>
): (...args: Args) => Promise<Result> {
  const tags = Array.from(new Set<CacheTag>([CACHE_TAGS.publicData, ...options.tags]))
  const revalidate = options.revalidate ?? PUBLIC_CACHE_TTL_SECONDS

  const cached = unstable_cache(
    async (...args: Args) => serializeWithDates(await query(...args)),
    ['public-data', name, query.toString()],
    { tags, revalidate }
  )

  return async (...args: Args) => parseWithDates<Result>(await cached(...args))
}

const JOUR_MS = 24 * 60 * 60 * 1000

/** Borne basse stable sur la journée UTC (J-2), pour filtrer ensuite sur `now`. */
export function getMatchWindowStart(now: Date): string {
  const start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - 2 * JOUR_MS
  return new Date(start).toISOString()
}

/** Début de la journée UTC courante (stable sur 24 h). */
export function getUtcDayStartIso(now: Date): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString()
}

/* ============================================================================
 * Réglages, saison & lieu à domicile
 * ========================================================================== */

export const getCachedSaisonFixee = cachedQuery(
  'saison-fixee',
  { tags: [CACHE_TAGS.saison, CACHE_TAGS.settings] },
  async (): Promise<number | null> => {
    const reglage = await prisma.setting.findUnique({ where: { key: 'saison_affichee' } })
    return lireSaison(reglage?.value)
  }
)

export const getCachedSettingValue = cachedQuery(
  'setting-value',
  { tags: [CACHE_TAGS.settings] },
  async (key: string): Promise<string | null> => {
    const setting = await prisma.setting.findUnique({ where: { key } })
    return setting?.value || null
  }
)

export function getCachedHeroBackgroundImage(): Promise<string | null> {
  return getCachedSettingValue('hero_background_image')
}

export function getCachedPageBackgroundImage(page: string): Promise<string | null> {
  return getCachedSettingValue(`${page}_background_image`)
}

const fetchLieuDomicileCached = cachedQuery(
  'lieu-domicile',
  { tags: [CACHE_TAGS.lieuDomicile, CACHE_TAGS.matchs] },
  async (): Promise<string | null> => {
    const lieux = await prisma.match.groupBy({
      by: ['lieu'],
      where: { domicile: true, lieu: { not: '' } },
      _count: { lieu: true },
      orderBy: { _count: { lieu: 'desc' } },
      take: 5,
    })
    const reel = lieux.find((l) => !/d[ée]termin|inconnu|^tbd$/i.test(l.lieu.trim()))
    const lieu = reel?.lieu.trim()
    if (!lieu) return null
    return gymnaseDuClub(lieu)?.nom ?? lieu
  }
)

export async function getCachedLieuDomicile(): Promise<string | null> {
  try {
    return await fetchLieuDomicileCached()
  } catch (error) {
    console.error('Lieu des matchs à domicile indisponible :', error)
    return null
  }
}

/* ============================================================================
 * Accueil
 * ========================================================================== */

const homeMatchSelect = {
  id: true,
  adversaire: true,
  date: true,
  lieu: true,
  domicile: true,
  competition: true,
  scoreEquipe: true,
  scoreAdversaire: true,
  termine: true,
  logoAdversaire: true,
} as const

export const getCachedHomeArticles = cachedQuery(
  'home-articles',
  { tags: [CACHE_TAGS.actus] },
  async () => {
    return prisma.article.findMany({
      where: { published: true },
      orderBy: { date: 'desc' },
      take: 4,
      select: {
        id: true,
        titre: true,
        categorie: true,
        date: true,
        image: true,
        resume: true,
        slug: true,
      },
    })
  }
)

export const getCachedHomeEquipes = cachedQuery(
  'home-equipes',
  { tags: [CACHE_TAGS.equipes, CACHE_TAGS.matchs, CACHE_TAGS.saison] },
  async (saisonStr: string) => {
    const saison = Number(saisonStr)
    return prisma.equipe.findMany({
      where: { published: true },
      orderBy: { ordre: 'asc' },
      select: {
        id: true,
        nom: true,
        categorie: true,
        genre: true,
        slug: true,
        featured: true,
        classement: { orderBy: { position: 'asc' }, select: { position: true, club: true } },
        matchs: {
          where: {
            published: true,
            termine: true,
            date: filtreDateSaison(saison),
            scoreEquipe: { not: null },
            scoreAdversaire: { not: null },
          },
          orderBy: { date: 'desc' },
          take: 1,
          select: homeMatchSelect,
        },
      },
    })
  }
)

export const getCachedHomeMatchs = cachedQuery(
  'home-matchs',
  { tags: [CACHE_TAGS.matchs, CACHE_TAGS.equipes] },
  async (weekendDebutIso: string, weekendFinIso: string, windowStartIso: string) => {
    const vendredi = new Date(weekendDebutIso)
    const dimanche = new Date(weekendFinIso)
    const windowStart = new Date(windowStartIso)

    const [prochainsPharesCandidats, matchsDomicile, matchsExterieur] = await Promise.all([
      prisma.match.findMany({
        where: {
          published: true,
          termine: false,
          domicile: true,
          date: { gte: windowStart },
          equipe: { published: true, featured: true },
        },
        orderBy: { date: 'asc' },
        select: { ...homeMatchSelect, equipeId: true },
      }),
      prisma.match.findMany({
        where: {
          published: true,
          domicile: true,
          date: { gte: vendredi, lte: dimanche },
          equipe: { published: true },
        },
        orderBy: { date: 'asc' },
        select: { ...homeMatchSelect, equipeId: true },
      }),
      prisma.match.count({
        where: {
          published: true,
          domicile: false,
          date: { gte: vendredi, lte: dimanche },
          equipe: { published: true },
        },
      }),
    ])

    return { prochainsPharesCandidats, matchsDomicile, matchsExterieur }
  }
)

export const getCachedHomePartenaires = cachedQuery(
  'home-partenaires',
  { tags: [CACHE_TAGS.partenaires] },
  async () => {
    const select = {
      id: true,
      nom: true,
      logo: true,
      site: true,
      partenaire_majeur: true,
    } as const
    const majeurs = await prisma.partenaire.findMany({
      where: { published: true, partenaire_majeur: true },
      orderBy: { ordre: 'asc' },
      take: 12,
      select,
    })
    if (majeurs.length > 0) return majeurs

    return prisma.partenaire.findMany({
      where: { published: true },
      orderBy: { ordre: 'asc' },
      take: 12,
      select,
    })
  }
)

/* ============================================================================
 * Actualités
 * ========================================================================== */

const articleListSelect = {
  id: true,
  titre: true,
  categorie: true,
  date: true,
  image: true,
  resume: true,
  slug: true,
} as const

export const getCachedActusListing = cachedQuery(
  'actus-listing',
  { tags: [CACHE_TAGS.actus] },
  async (categoryFilter: string, pageStr: string) => {
    const page = Number(pageStr)
    const where = {
      published: true,
      ...(categoryFilter ? { categorie: categoryFilter } : {}),
    }
    const featuredSelect = { ...articleListSelect, contenu: true } as const

    const [vedette, plusRecent, categories] = await Promise.all([
      prisma.article.findFirst({
        where: { ...where, vedette: true },
        orderBy: { date: 'desc' },
        select: featuredSelect,
      }),
      prisma.article.findFirst({
        where,
        orderBy: { date: 'desc' },
        select: featuredSelect,
      }),
      prisma.article.findMany({
        where: { published: true },
        select: { categorie: true },
        distinct: ['categorie'],
        orderBy: { categorie: 'asc' },
      }),
    ])

    const featured = vedette ?? plusRecent
    const gridWhere = featured ? { ...where, id: { not: featured.id } } : where

    const [articles, total] = await Promise.all([
      prisma.article.findMany({
        where: gridWhere,
        orderBy: { date: 'desc' },
        skip: (page - 1) * ACTUS_PER_PAGE,
        take: ACTUS_PER_PAGE,
        select: articleListSelect,
      }),
      prisma.article.count({ where: gridWhere }),
    ])

    return { featured, categories, articles, total }
  }
)

const fetchPublishedArticleBySlug = cachedQuery(
  'article-by-slug',
  { tags: [CACHE_TAGS.actus] },
  async (slug: string) => {
    return prisma.article.findUnique({
      where: { slug, published: true },
    })
  }
)

/** Dédupliqué entre `generateMetadata` et `ArticlePage` sur le même rendu. */
export const getCachedArticleBySlug = cache(async (slug: string) => {
  return fetchPublishedArticleBySlug(slug)
})

const articleSimilarSelect = {
  id: true,
  titre: true,
  slug: true,
  image: true,
  date: true,
} as const

export const getCachedArticleLireAussi = cachedQuery(
  'article-lire-aussi',
  { tags: [CACHE_TAGS.actus] },
  async (articleIdStr: string, categorie: string) => {
    const articleId = Number(articleIdStr)
    const similarArticles = await prisma.article.findMany({
      where: {
        published: true,
        categorie,
        NOT: { id: articleId },
      },
      take: 3,
      orderBy: { date: 'desc' },
      select: articleSimilarSelect,
    })

    if (similarArticles.length >= 3) return similarArticles

    const complements = await prisma.article.findMany({
      where: {
        published: true,
        id: { notIn: [articleId, ...similarArticles.map((a) => a.id)] },
      },
      take: 3 - similarArticles.length,
      orderBy: { date: 'desc' },
      select: articleSimilarSelect,
    })

    return [...similarArticles, ...complements]
  }
)

export const getCachedPublishedEquipesLight = cachedQuery(
  'equipes-light',
  { tags: [CACHE_TAGS.equipes] },
  async () => {
    return prisma.equipe.findMany({
      where: { published: true },
      orderBy: { ordre: 'asc' },
      select: { id: true, nom: true, categorie: true, slug: true },
    })
  }
)

export const getCachedEquipeContexteArticle = cachedQuery(
  'equipe-contexte-article',
  { tags: [CACHE_TAGS.equipes, CACHE_TAGS.matchs] },
  async (equipeIdStr: string, windowStartIso: string) => {
    const equipeId = Number(equipeIdStr)
    const windowStart = new Date(windowStartIso)
    const [classement, prochainsMatchs] = await Promise.all([
      prisma.classement.findMany({
        where: { equipeId },
        select: { club: true, position: true },
      }),
      prisma.match.findMany({
        where: {
          equipeId,
          published: true,
          termine: false,
          date: { gte: windowStart },
        },
        orderBy: { date: 'asc' },
        select: { adversaire: true, date: true, domicile: true },
      }),
    ])
    return { classement, prochainsMatchs }
  }
)

/* ============================================================================
 * Équipes
 * ========================================================================== */

export const getCachedEquipesList = cachedQuery(
  'equipes-list',
  { tags: [CACHE_TAGS.equipes, CACHE_TAGS.matchs] },
  async (windowStartIso: string) => {
    const windowStart = new Date(windowStartIso)
    return prisma.equipe.findMany({
      where: { published: true },
      orderBy: { ordre: 'asc' },
      select: {
        id: true,
        nom: true,
        slug: true,
        categorie: true,
        photo: true,
        entrainements: { select: { id: true, jour: true, horaire: true }, orderBy: { id: 'asc' } },
        classement: { select: { position: true, club: true } },
        matchs: {
          where: { published: true, termine: false, date: { gte: windowStart } },
          orderBy: { date: 'asc' },
          select: { adversaire: true, date: true, domicile: true },
        },
      },
    })
  }
)

const fetchEquipeBySlug = cachedQuery(
  'equipe-by-slug',
  { tags: [CACHE_TAGS.equipes, CACHE_TAGS.matchs, CACHE_TAGS.saison] },
  async (slug: string, saisonStr: string) => {
    const saison = Number(saisonStr)
    return prisma.equipe.findUnique({
      where: { slug, published: true },
      include: {
        entrainements: true,
        matchs: {
          where: {
            published: true,
            date: filtreDateSaison(saison),
          },
          orderBy: {
            date: 'asc',
          },
        },
        classement: {
          orderBy: {
            position: 'asc',
          },
        },
      },
    })
  }
)

/** Dédupliqué entre `generateMetadata` et `EquipePage` sur le même rendu. */
export const getCachedEquipeBySlug = cache(async (slug: string, saison: number) => {
  return fetchEquipeBySlug(slug, String(saison))
})

/* ============================================================================
 * Partenaires
 * ========================================================================== */

export const getCachedPartenairesList = cachedQuery(
  'partenaires-list',
  { tags: [CACHE_TAGS.partenaires] },
  async () => {
    return prisma.partenaire.findMany({
      where: { published: true },
      orderBy: [{ partenaire_majeur: 'desc' }, { ordre: 'asc' }, { nom: 'asc' }],
      select: {
        id: true,
        nom: true,
        slug: true,
        categorie: true,
        logo: true,
        description: true,
        promoActive: true,
        promoTitre: true,
        promoCode: true,
        promoExpiration: true,
      },
    })
  }
)

const fetchPartenaireBySlug = cachedQuery(
  'partenaire-by-slug',
  { tags: [CACHE_TAGS.partenaires] },
  async (slug: string) => {
    return prisma.partenaire.findUnique({
      where: { slug, published: true },
    })
  }
)

/** Dédupliqué entre `generateMetadata` et `PartenaireDetailPage` sur le même rendu. */
export const getCachedPartenaireBySlug = cache(async (slug: string) => {
  return fetchPartenaireBySlug(slug)
})

export const getCachedAutresPartenaires = cachedQuery(
  'autres-partenaires',
  { tags: [CACHE_TAGS.partenaires] },
  async (excludeIdStr: string, categorie: string) => {
    return prisma.partenaire.findMany({
      where: {
        published: true,
        id: { not: Number(excludeIdStr) },
        categorie,
      },
      take: 3,
      orderBy: [{ partenaire_majeur: 'desc' }, { ordre: 'asc' }],
    })
  }
)

/* ============================================================================
 * Arbitrage
 * ========================================================================== */

export const getCachedReglagesArbitrage = cachedQuery(
  'arbitrage-reglages',
  { tags: [CACHE_TAGS.arbitrage, CACHE_TAGS.settings] },
  async (): Promise<ReglagesArbitrage> => {
    const reglages = await prisma.setting.findMany({
      where: { key: { in: [CLE_BAREME_KM, CLE_EMAIL_COMPTABLE] } },
    })
    const valeur = (cle: string) => reglages.find((r) => r.key === cle)?.value?.trim() || null
    return {
      emailComptable: valeur(CLE_EMAIL_COMPTABLE) ?? EMAIL_COMPTABLE_DEFAUT,
      baremeKmCentimes: lireBareme(valeur(CLE_BAREME_KM)),
    }
  }
)

const fetchArbitrageMatchsRecents = cachedQuery(
  'arbitrage-matchs-recents',
  { tags: [CACHE_TAGS.arbitrage, CACHE_TAGS.matchs, CACHE_TAGS.equipes] },
  async (dayStartIso: string) => {
    const dayStart = new Date(dayStartIso).getTime()
    return prisma.match.findMany({
      where: {
        domicile: true,
        published: true,
        date: { gte: new Date(dayStart - 45 * JOUR_MS), lte: new Date(dayStart + 2 * JOUR_MS) },
      },
      orderBy: { date: 'desc' },
      take: 80,
      select: {
        id: true,
        date: true,
        adversaire: true,
        lieu: true,
        competition: true,
        equipe: { select: { nom: true } },
      },
    })
  }
)

export async function getCachedArbitrageMatchsRecents(now: Date) {
  try {
    return await fetchArbitrageMatchsRecents(getUtcDayStartIso(now))
  } catch {
    return []
  }
}

/* ============================================================================
 * Sitemap
 * ========================================================================== */

export const getCachedSitemapData = cachedQuery(
  'sitemap',
  { tags: [CACHE_TAGS.actus, CACHE_TAGS.equipes, CACHE_TAGS.partenaires] },
  async () => {
    const [articles, equipes, partenaires] = await Promise.all([
      prisma.article.findMany({
        where: { published: true },
        select: { slug: true, updatedAt: true },
      }),
      prisma.equipe.findMany({
        where: { published: true },
        select: { slug: true, updatedAt: true },
      }),
      prisma.partenaire.findMany({
        where: { published: true, slug: { not: null } },
        select: { slug: true, updatedAt: true },
      }),
    ])
    return { articles, equipes, partenaires }
  }
)
