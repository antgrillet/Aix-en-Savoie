import { NextRequest, NextResponse } from 'next/server'
import { getSessionCookie } from 'better-auth/cookies'
import { auth } from '@/lib/auth'
import { encodeActusView, parseActusSearchParams } from '@/lib/actus-view'

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname

  // Variantes filtrées/paginées de /actus : réécriture vers la route statique
  // interne, l'URL publique ne change pas (voir src/lib/actus-view.ts).
  if (pathname === '/actus') {
    const view = parseActusSearchParams(request.nextUrl.searchParams)
    if (!view) return NextResponse.next()

    const target = new URL(`/actus-filtres/${encodeActusView(view)}`, request.url)
    return NextResponse.rewrite(target)
  }

  if (!pathname.startsWith('/admin')) return NextResponse.next()

  // Vérifier la session avant que Next.js ne rende les pages et leurs données.
  if (getSessionCookie(request)) {
    try {
      const session = await auth.api.getSession({ headers: request.headers })
      if (session?.user.role === 'admin') return NextResponse.next()
    } catch {
      // Un échec de validation ne doit jamais ouvrir l'accès à l'administration.
    }
  }

  const loginUrl = new URL('/login', request.url)
  loginUrl.searchParams.set('from', pathname)
  return NextResponse.redirect(loginUrl)
}

export const config = {
  matcher: [
    '/admin/:path*',
    // Le proxy ne s'exécute sur /actus que si un paramètre de vue est présent.
    { source: '/actus', has: [{ type: 'query', key: 'categorie' }] },
    { source: '/actus', has: [{ type: 'query', key: 'page' }] },
  ],
}
