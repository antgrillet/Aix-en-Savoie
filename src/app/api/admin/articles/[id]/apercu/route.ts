import { NextResponse } from 'next/server'
import { draftMode } from 'next/headers'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { requireAdmin } from '@/lib/auth-utils'

/**
 * Prévisualisation d'un article (brouillon compris) par un admin.
 * Active le Draft Mode puis redirige vers la page publique : celle-ci est
 * alors rendue à la demande, hors cache, et vérifie à nouveau la session admin.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  await requireAdmin()

  const { id } = await params
  if (!/^\d+$/.test(id)) {
    return NextResponse.json({ error: 'Article invalide' }, { status: 400 })
  }

  const articleId = Number.parseInt(id, 10)
  if (!Number.isSafeInteger(articleId) || articleId <= 0) {
    return NextResponse.json({ error: 'Article invalide' }, { status: 400 })
  }

  const article = await prisma.article.findUnique({
    where: { id: articleId },
    select: { slug: true },
  })
  if (!article) {
    return NextResponse.json({ error: 'Article introuvable' }, { status: 404 })
  }

  const draft = await draftMode()
  draft.enable()

  // Redirection construite depuis la base, jamais depuis la requête.
  redirect(`/actus/${encodeURIComponent(article.slug)}`)
}
