'use client'

import { useSyncExternalStore } from 'react'

const emptySubscribe = () => () => {}

/**
 * Heure de référence (ms) pour un affichage qui dépend de la date dans une page
 * servie depuis le cache ISR : évite tout écart d'hydratation entre le HTML mis
 * en cache et le premier rendu navigateur, puis bascule sur l'heure courante.
 */
export function useRenderTime(renderedAt?: number): number {
  const hydrated = useSyncExternalStore(emptySubscribe, () => true, () => false)
  return !hydrated && renderedAt !== undefined ? renderedAt : new Date().getTime()
}
