import {
  evaluatePhotoAuthenticity,
  parseJpegExifMetadata,
  type PhotoAuthenticityReport,
} from './photoAuthenticity';

export async function compressImageFile(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    const maxDim = 1024;
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not process image in browser.');
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.78);
  } finally {
    bitmap.close();
  }
}

/**
 * Inspects original JPEG EXIF camera timestamp & filename authenticity BEFORE
 * canvas re-encoding strips EXIF metadata for citizen privacy.
 */
export async function inspectAndCompressImageFile(file: File): Promise<{
  dataUrl: string;
  authenticity: PhotoAuthenticityReport;
}> {
  let exif = {};
  try {
    // Only need the first 128 KB where JPEG APP1 EXIF headers live
    const headBuffer = await file.slice(0, 131_072).arrayBuffer();
    exif = parseJpegExifMetadata(new Uint8Array(headBuffer));
  } catch {
    exif = {};
  }

  const authenticity = evaluatePhotoAuthenticity({
    fileName: file.name,
    lastModifiedMs: file.lastModified,
    exif,
  });

  const dataUrl = await compressImageFile(file);
  return { dataUrl, authenticity };
}
