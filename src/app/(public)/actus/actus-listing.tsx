import { ArticlesGrid } from '@/components/news/ArticlesGrid'
import { NewsFilters } from '@/components/news/NewsFilters'
import { FeaturedArticle } from '@/components/news/FeaturedArticle'
import { NewsPagination } from '@/components/news/NewsPagination'
import { calculateReadingTime } from '@/lib/reading-time'
import { PageBackground } from '@/components/layout/PageBackground'
import { BreadcrumbSchema } from '@/components/seo/StructuredData'
import { ACTUS_PER_PAGE, getActusCategoryFilter, type ActusView } from '@/lib/actus-view'
import { getCachedActusListing, getCachedPageBackgroundImage } from '@/lib/public-data'

/**
 * Rendu de /actus et de ses variantes filtrées/paginées (voir src/lib/actus-view.ts).
 */
export async function ActusListing({ view }: { view: ActusView }) {
  const { categorie, page } = view
  const categoryFilter = getActusCategoryFilter(view) ?? ''

  const [{ featured, categories, articles, total }, backgroundImage] = await Promise.all([
    getCachedActusListing(categoryFilter, String(page)),
    getCachedPageBackgroundImage('actus'),
  ])

  const totalPages = Math.ceil(total / ACTUS_PER_PAGE)
  const showFeatured = Boolean(featured) && page === 1

  return (
    <div className="pt-24 min-h-screen bg-zinc-900 relative overflow-hidden">
      <BreadcrumbSchema
        items={[
          { name: 'Accueil', url: '/' },
          { name: 'Actualités', url: '/actus' },
        ]}
      />
      {/* Background */}
      <PageBackground imageUrl={backgroundImage} />

      <div className="relative z-10 mx-auto max-w-6xl px-4 pb-20 pt-8 sm:px-6 md:pt-11 lg:px-8">
        {/* Header */}
        <header className="mb-8 text-center">
          <h1 className="mb-2 font-display text-4xl font-extrabold leading-[1.1] tracking-[-0.02em] text-white md:text-5xl">
            Nos Actualités
          </h1>
          <p className="text-base text-neutral-300 md:text-lg">
            Suivez toute l&apos;actualité du HBC Aix-en-Savoie
          </p>
        </header>

        {/* Filters */}
        <div className="mb-8">
          <NewsFilters
            categories={categories.map((c) => c.categorie)}
            currentCategory={categorie}
          />
        </div>

        {showFeatured && featured && (
          <FeaturedArticle
            article={featured}
            readingTime={calculateReadingTime(featured.contenu)}
          />
        )}

        {articles.length > 0 ? (
          <section aria-labelledby="actus-liste">
            <h2 id="actus-liste" className="sr-only">
              {showFeatured ? 'Autres actualités' : 'Actualités'}
            </h2>
            <ArticlesGrid articles={articles} />
          </section>
        ) : (
          !showFeatured && (
            <div className="py-20 text-center">
              <p className="font-display text-lg text-neutral-400">
                {page > 1
                  ? 'Cette page ne contient aucun article.'
                  : 'Aucun article trouvé dans cette catégorie.'}
              </p>
            </div>
          )
        )}

        <NewsPagination page={page} totalPages={totalPages} categorie={categorie} />
      </div>
    </div>
  )
}
