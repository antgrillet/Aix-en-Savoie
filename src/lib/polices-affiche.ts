import { Anton, Great_Vibes, Montserrat } from 'next/font/google'

/**
 * Polices chargées uniquement sur la page d'accueil : Anton pour les capitales
 * des affiches, Great Vibes pour le mot orange manuscrit, et Montserrat (700)
 * pour les titres des actualités à la une.
 */
export const anton = Anton({
  weight: '400',
  subsets: ['latin'],
  variable: '--font-anton',
  display: 'swap',
})

export const scriptAffiche = Great_Vibes({
  weight: '400',
  subsets: ['latin'],
  variable: '--font-script',
  display: 'swap',
})

export const montserrat = Montserrat({
  weight: ['700'],
  subsets: ['latin'],
  variable: '--font-montserrat',
  display: 'swap',
})
