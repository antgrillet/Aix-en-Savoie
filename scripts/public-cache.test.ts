import assert from 'node:assert/strict'
import { describe, expect, test } from 'bun:test'
import sharp from 'sharp'
import { parseWithDates, serializeWithDates } from '../src/lib/cache-serialization'
import {
  decodeActusView,
  encodeActusView,
  getActusCategoryFilter,
  getActusMetadataInput,
  parseActusSearchParams,
} from '../src/lib/actus-view'
import { checkRevalidateAuthorization } from '../src/lib/revalidate-secret'
import { optimizeUploadedImage, replaceFileExtension } from '../src/lib/image-upload'

describe('cache-serialization', () => {
  test('préserve les Date, y compris imbriquées, sans altérer les chaînes ISO', () => {
    const value = {
      date: new Date('2026-10-03T14:00:00.000Z'),
      matchs: [{ id: 1, date: new Date('2026-10-04T08:30:00.000Z'), score: null }],
      texte: '2026-10-03T14:00:00.000Z',
      json: { citation: 'ok' },
    }

    const roundTrip = parseWithDates<typeof value>(serializeWithDates(value))

    assert.ok(roundTrip.date instanceof Date)
    assert.equal(roundTrip.date.toISOString(), '2026-10-03T14:00:00.000Z')
    assert.ok(roundTrip.matchs[0].date instanceof Date)
    assert.equal(roundTrip.matchs[0].date.getTime(), value.matchs[0].date.getTime())
    assert.equal(roundTrip.texte, '2026-10-03T14:00:00.000Z')
    assert.deepEqual(roundTrip.json, { citation: 'ok' })
    assert.equal(roundTrip.matchs[0].score, null)
    assert.equal(parseWithDates(serializeWithDates(null)), null)
  })
})

describe('actus-view', () => {
  test('/actus sans filtre ni pagination reste la page statique', () => {
    for (const query of [
      '',
      'page=1',
      'categorie=',
      'categorie=TOUS',
      'categorie=TOUS&page=1',
      'page=abc',
      'page=-2',
      'utm_source=x',
    ]) {
      assert.equal(parseActusSearchParams(new URLSearchParams(query)), null, query)
    }
  })

  test('les variantes gardent catégorie, page, canonique et noindex', () => {
    const filtered = parseActusSearchParams(new URLSearchParams('categorie=Vie du club&page=2'))
    assert.deepEqual(filtered, { categorie: 'Vie du club', page: 2 })
    assert.deepEqual(decodeActusView(encodeActusView(filtered!)), filtered)
    assert.equal(getActusCategoryFilter(filtered!), 'Vie du club')
    assert.deepEqual(getActusMetadataInput(filtered!), {
      title: 'Actualités - Vie du club - Page 2',
      description: "Suivez toute l'actualité du HBC Aix-en-Savoie.",
      path: '/actus?categorie=Vie+du+club&page=2',
      noindex: true,
    })

    const paginated = parseActusSearchParams(new URLSearchParams('page=3'))
    assert.deepEqual(paginated, { page: 3 })
    assert.deepEqual(getActusMetadataInput(paginated!), {
      title: 'Actualités - Page 3',
      description: "Suivez toute l'actualité du HBC Aix-en-Savoie.",
      path: '/actus?page=3',
      noindex: true,
    })

    const tousPage2 = parseActusSearchParams(new URLSearchParams('categorie=TOUS&page=2'))
    assert.deepEqual(tousPage2, { page: 2 })

    const accent = { categorie: 'Équipe & Jeunes/U13 ?', page: 1 }
    const token = encodeActusView(accent)
    assert.match(token, /^[A-Za-z0-9_-]+$/)
    assert.deepEqual(decodeActusView(token), accent)
  })

  test('un segment invalide ou par défaut est refusé', () => {
    assert.equal(decodeActusView('pas-du-json'), null)
    assert.equal(decodeActusView('../../admin'), null)
    assert.equal(decodeActusView(encodeActusView({ page: 1 })), null)
    assert.equal(decodeActusView(Buffer.from('{"p":0}').toString('base64url')), null)
    assert.equal(decodeActusView(Buffer.from('{"p":1.5,"c":"x"}').toString('base64url')), null)
    assert.equal(decodeActusView(Buffer.from('{"p":1,"c":""}').toString('base64url')), null)
    assert.equal(decodeActusView(Buffer.from('{"p":1,"c":"TOUS"}').toString('base64url')), null)
    assert.equal(decodeActusView(Buffer.from('[1]').toString('base64url')), null)
  })
})

describe('revalidate-secret', () => {
  test('échoue fermé lorsque le secret est absent, trop court ou invalide', () => {
    const secret = 'a'.repeat(40)

    assert.equal(checkRevalidateAuthorization(`Bearer ${secret}`, undefined), 'not-configured')
    assert.equal(checkRevalidateAuthorization(`Bearer ${secret}`, ''), 'not-configured')
    assert.equal(checkRevalidateAuthorization('Bearer court', 'court'), 'not-configured')
    assert.equal(checkRevalidateAuthorization(null, secret), 'unauthorized')
    assert.equal(checkRevalidateAuthorization(secret, secret), 'unauthorized')
    assert.equal(checkRevalidateAuthorization(`Bearer ${secret}x`, secret), 'unauthorized')
    assert.equal(checkRevalidateAuthorization(`Bearer ${'a'.repeat(39)}`, secret), 'unauthorized')
    assert.equal(checkRevalidateAuthorization(`Bearer ${secret}`, secret), 'ok')
  })
})

describe('image-upload (sharp)', () => {
  test('redimensionne au plus à 1920 px, convertit en WebP et retire les EXIF', async () => {
    const source = await sharp({
      create: { width: 2400, height: 1200, channels: 3, background: { r: 230, g: 100, b: 20 } },
    })
      .withExif({ IFD0: { Software: 'TestCamera', Copyright: 'SecretGPS' } })
      .jpeg({ quality: 95 })
      .toBuffer()

    const result = await optimizeUploadedImage(source, 'image/jpeg')
    expect(result.contentType).toBe('image/webp')
    expect(result.extension).toBe('webp')

    const meta = await sharp(result.buffer).metadata()
    expect(meta.format).toBe('webp')
    expect(meta.width).toBe(1920)
    expect(meta.height).toBe(960)
    expect(meta.exif).toBeUndefined()
  })

  test("n'agrandit pas les petites images", async () => {
    const source = await sharp({
      create: { width: 320, height: 180, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 0.5 } },
    })
      .png()
      .toBuffer()

    const result = await optimizeUploadedImage(source, 'image/png')
    const meta = await sharp(result.buffer).metadata()
    expect(meta.format).toBe('webp')
    expect(meta.width).toBe(320)
    expect(meta.height).toBe(180)
    expect(meta.hasAlpha).toBe(true)
  })

  test('conserve un GIF sans le réencoder', async () => {
    const fakeGif = Buffer.from('GIF89a')
    const result = await optimizeUploadedImage(fakeGif, 'image/gif')
    expect(result.contentType).toBe('image/gif')
    expect(result.extension).toBe('gif')
    expect(result.buffer.equals(fakeGif)).toBe(true)
  })

  test('rejette un buffer corrompu', async () => {
    await expect(optimizeUploadedImage(Buffer.from('pas-une-image'), 'image/jpeg')).rejects.toThrow()
  })

  test('replaceFileExtension remplace proprement les extensions', () => {
    expect(replaceFileExtension('photo.JPG', 'webp')).toBe('photo.webp')
    expect(replaceFileExtension('logo.club.png', 'webp')).toBe('logo.club.webp')
    expect(replaceFileExtension('sans-extension', 'webp')).toBe('sans-extension.webp')
  })
})
