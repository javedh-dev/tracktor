export const HEIF_EXTENSIONS = ['.heic', '.heif'];

export function isHeifFilename(filename: string): boolean {
  return HEIF_EXTENSIONS.some((extension) => filename.toLowerCase().endsWith(extension));
}

export function isPreviewableImage(filename: string): boolean {
  return isHeifFilename(filename) || /\.(gif|jpe?g|png|webp)$/i.test(filename);
}
