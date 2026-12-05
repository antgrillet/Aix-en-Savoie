import sharp from 'sharp'

export const UPLOAD_MAX_DIMENSION = 1920
export const UPLOAD_WEBP_QUALITY = 82

export interface OptimizedUpload {
  buffer: Buffer
  contentType: string
  extension: string
}

/**
 * Optimise une image avant son envoi sur Vercel Blob :
 * - hors SVG et GIF : applique l'orientation EXIF, redimensionne au plus à
 *   1920 px sans agrandir, convertit en WebP (q=82) et retire les métadonnées EXIF ;
 * - GIF (et SVG par précaution) : conservé tel quel pour préserver l'animation.
 */
export async function optimizeUploadedImage(
  input: Buffer,
  mimeType: string
): Promise<OptimizedUpload> {
  if (mimeType === 'image/gif' || mimeType === 'image/svg+xml') {
    return {
      buffer: input,
      contentType: mimeType,
      extension: mimeType === 'image/gif' ? 'gif' : 'svg',
    }
  }

  const buffer = await sharp(input)
    .rotate()
    .resize({
      width: UPLOAD_MAX_DIMENSION,
      height: UPLOAD_MAX_DIMENSION,
      fit: 'inside',
      withoutEnlargement: true,
    })
    .webp({ quality: UPLOAD_WEBP_QUALITY })
    .toBuffer()

  return {
    buffer,
    contentType: 'image/webp',
    extension: 'webp',
  }
}

export function replaceFileExtension(filename: string, nextExtension: string): string {
  const withoutExt = filename.replace(/\.[^.]+$/, '')
  const base = withoutExt || 'image'
  return `${base}.${nextExtension}`
}
