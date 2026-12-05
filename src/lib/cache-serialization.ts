/**
 * Sérialisation JSON qui préserve les instances `Date`.
 *
 * `unstable_cache` stocke ses valeurs en JSON : sans précaution, une `Date`
 * revient en chaîne de caractères à chaud alors qu'elle reste `Date` à froid.
 */

const DATE_MARKER = '__cachedDate'

export function serializeWithDates(value: unknown): string {
  return JSON.stringify(value, function (this: Record<string, unknown>, key, current: unknown) {
    const raw = this[key]
    return raw instanceof Date ? { [DATE_MARKER]: raw.toISOString() } : current
  })
}

export function parseWithDates<T>(text: string): T {
  return JSON.parse(text, (_key, value: unknown) => {
    if (
      value !== null &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      Object.keys(value).length === 1 &&
      typeof (value as Record<string, unknown>)[DATE_MARKER] === 'string'
    ) {
      return new Date((value as Record<string, string>)[DATE_MARKER])
    }
    return value
  }) as T
}
