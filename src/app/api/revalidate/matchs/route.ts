import { NextResponse } from 'next/server'
import { checkRevalidateAuthorization } from '@/lib/revalidate-secret'
import { revalidateMatchsPublic } from '@/lib/public-revalidation'

/**
 * Invalidation des pages et caches publics après la synchro FFHANDBALL, qui
 * écrit en base hors de Next (.github/workflows/sync-matches.yml).
 *
 * POST /api/revalidate/matchs
 * Authorization: Bearer <REVALIDATE_SECRET>
 *
 * Aucune lecture base : la route expire uniquement les tags et routes concernés.
 */
export async function POST(request: Request) {
  const auth = checkRevalidateAuthorization(
    request.headers.get('authorization'),
    process.env.REVALIDATE_SECRET
  )

  if (auth === 'not-configured') {
    console.error('Revalidation des matchs refusée : REVALIDATE_SECRET absent ou trop court')
    return NextResponse.json({ error: 'Revalidation non configurée' }, { status: 503 })
  }

  if (auth !== 'ok') {
    return NextResponse.json({ error: 'Non autorisé' }, { status: 401 })
  }

  revalidateMatchsPublic()

  return NextResponse.json({ revalidated: true, now: Date.now() })
}
