export const MAX_PHOTO_AGE_HOURS = 24;

export interface ParsedExifMetadata {
  dateTimeOriginal?: string;
  software?: string;
  make?: string;
  model?: string;
}

export interface PhotoAuthenticityReport {
  allowed: boolean;
  freshness: 'fresh' | 'unverified_camera' | 'too_old';
  ageHours: number | null;
  capturedAtIso: string | null;
  cameraLabel: string;
  exifMissing: boolean;
  suspectedDownload: boolean;
  warnings: string[];
  summary: string;
}

const DOWNLOAD_OR_STOCK_FILENAME_PATTERNS = [
  /shutterstock/i,
  /getty/i,
  /istock/i,
  /alamy/i,
  /dreamstime/i,
  /123rf/i,
  /unsplash/i,
  /pexels/i,
  /pixabay/i,
  /google/i,
  /\bdownload(ed)?\b/i,
  /\bscreenshot\b/i,
  /screen[\s_-]?shot/i,
  /whatsapp[\s_-]?image/i,
  /fb_img/i,
  /pinterest/i,
  /midjourney/i,
  /dall[\s_-]?e/i,
  /chatgpt/i,
];

const EDITED_OR_AI_SOFTWARE_PATTERNS = [
  /photoshop/i,
  /canva/i,
  /gimp/i,
  /midjourney/i,
  /dall[\s_-]?e/i,
  /stable[\s_-]?diffusion/i,
  /adobe/i,
];

/**
 * Parses EXIF DateTime format "YYYY:MM:DD HH:MM:SS" into an epoch timestamp (local time).
 */
export function parseExifDateString(raw?: string): number | null {
  if (!raw) return null;
  const m = raw.trim().match(/^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const hour = Number(m[4]);
  const min = Number(m[5]);
  const sec = Number(m[6]);
  if (year < 2000 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const dt = new Date(year, month - 1, day, hour, min, sec);
  return Number.isFinite(dt.getTime()) ? dt.getTime() : null;
}

function readAscii(view: DataView, offset: number, length: number): string {
  let out = '';
  const end = Math.min(view.byteLength, offset + length);
  for (let i = offset; i < end; i++) {
    const code = view.getUint8(i);
    if (code === 0) break;
    out += String.fromCharCode(code);
  }
  return out.trim();
}

/**
 * Lightweight pure-JS JPEG EXIF APP1 parser (no external dependencies).
 * Extracts camera Make, Model, Software, and DateTimeOriginal / DateTimeDigitized / DateTime.
 */
export function parseJpegExifMetadata(bytes: Uint8Array): ParsedExifMetadata {
  const result: ParsedExifMetadata = {};
  if (bytes.byteLength < 12 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    return result;
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 2;

  while (offset + 4 < view.byteLength) {
    if (view.getUint8(offset) !== 0xff) break;
    const marker = view.getUint8(offset + 1);
    if (marker === 0xda || marker === 0xd9) break; // SOS or EOI
    const segLen = view.getUint16(offset + 2, false);
    if (segLen < 2 || offset + 2 + segLen > view.byteLength) break;

    if (marker === 0xe1) {
      const header = readAscii(view, offset + 4, 6);
      if (header === 'Exif') {
        const tiffStart = offset + 10;
        if (tiffStart + 8 > view.byteLength) return result;
        const endian = readAscii(view, tiffStart, 2);
        const little = endian === 'II';
        if (!little && endian !== 'MM') return result;

        const firstIfdOffset = view.getUint32(tiffStart + 4, little);
        const readIfd = (ifdStart: number): number | null => {
          if (ifdStart < 0 || ifdStart + 2 > view.byteLength) return null;
          const entries = view.getUint16(ifdStart, little);
          let exifSubIfd: number | null = null;
          for (let i = 0; i < entries; i++) {
            const entryOff = ifdStart + 2 + i * 12;
            if (entryOff + 12 > view.byteLength) break;
            const tag = view.getUint16(entryOff, little);
            const type = view.getUint16(entryOff + 2, little);
            const count = view.getUint32(entryOff + 4, little);

            if (tag === 0x8769) {
              exifSubIfd = tiffStart + view.getUint32(entryOff + 8, little);
              continue;
            }
            if (type === 2 && count > 0 && count <= 128) {
              const strOff =
                count <= 4 ? entryOff + 8 : tiffStart + view.getUint32(entryOff + 8, little);
              const val = readAscii(view, strOff, count);
              if (tag === 0x010f && val) result.make = val;
              else if (tag === 0x0110 && val) result.model = val;
              else if (tag === 0x0131 && val) result.software = val;
              else if ((tag === 0x9003 || tag === 0x9004) && val) {
                result.dateTimeOriginal = val;
              } else if (tag === 0x0132 && val && !result.dateTimeOriginal) {
                result.dateTimeOriginal = val;
              }
            }
          }
          return exifSubIfd;
        };

        const subIfd = readIfd(tiffStart + firstIfdOffset);
        if (subIfd !== null) readIfd(subIfd);
        return result;
      }
    }

    offset += 2 + segLen;
  }

  return result;
}

/**
 * Evaluates photo freshness (max 24 hours) and download/screenshot heuristics.
 * Honest advisory safeguard: EXIF can be stripped by OS/browsers, so missing EXIF
 * is flagged for Officer Desk verification rather than claiming 100% certainty.
 */
export function evaluatePhotoAuthenticity(params: {
  fileName: string;
  lastModifiedMs?: number | null;
  exif?: ParsedExifMetadata | null;
  nowMs?: number;
  maxAgeHours?: number;
}): PhotoAuthenticityReport {
  const now = params.nowMs ?? Date.now();
  const maxHours = params.maxAgeHours ?? MAX_PHOTO_AGE_HOURS;
  const exif = params.exif || {};
  const warnings: string[] = [];

  const exifTimestamp = parseExifDateString(exif.dateTimeOriginal);
  const exifMissing = exifTimestamp === null;

  const effectiveTimestamp =
    exifTimestamp ??
    (typeof params.lastModifiedMs === 'number' &&
    Number.isFinite(params.lastModifiedMs) &&
    params.lastModifiedMs > 0
      ? params.lastModifiedMs
      : null);

  let ageHours: number | null = null;
  if (effectiveTimestamp !== null) {
    const diffHours = (now - effectiveTimestamp) / (1000 * 60 * 60);
    // Guard against minor device clock skew (up to 15 min ahead treated as 0h)
    ageHours = diffHours < 0 && diffHours > -0.25 ? 0 : Number(diffHours.toFixed(1));
  }

  const cameraLabel = [exif.make, exif.model].filter(Boolean).join(' ').trim();

  const filenameSuspect = DOWNLOAD_OR_STOCK_FILENAME_PATTERNS.some((re) =>
    re.test(params.fileName || '')
  );
  const softwareSuspect = Boolean(
    exif.software && EDITED_OR_AI_SOFTWARE_PATTERNS.some((re) => re.test(exif.software!))
  );
  const suspectedDownload = filenameSuspect || softwareSuspect;

  if (filenameSuspect) {
    warnings.push(
      'File name looks like a web download, stock photo, or screenshot — please upload an original camera photo.'
    );
  }
  if (softwareSuspect) {
    warnings.push(
      `Photo metadata shows editing/AI software (${exif.software}) — Officer review required.`
    );
  }

  // Enforce 24-hour freshness cap
  if (ageHours !== null && ageHours > maxHours) {
    const days = (ageHours / 24).toFixed(1);
    warnings.push(
      `Photo is ~${days} day(s) old (exceeds ${maxHours}-hour freshness limit). Please capture a fresh camera photo.`
    );
    return {
      allowed: false,
      freshness: 'too_old',
      ageHours,
      capturedAtIso: effectiveTimestamp ? new Date(effectiveTimestamp).toISOString() : null,
      cameraLabel,
      exifMissing,
      suspectedDownload,
      warnings,
      summary: `Rejected: Photo is older than ${maxHours} hours (~${days} days old). Only live or recent (<24h) camera photos are accepted.`,
    };
  }

  if (exifMissing) {
    warnings.push(
      'Camera EXIF capture timestamp not found (common on screenshots, forwards, or downloads). Officer Desk will review.'
    );
    return {
      allowed: !suspectedDownload,
      freshness: 'unverified_camera',
      ageHours,
      capturedAtIso: effectiveTimestamp ? new Date(effectiveTimestamp).toISOString() : null,
      cameraLabel,
      exifMissing: true,
      suspectedDownload,
      warnings,
      summary: suspectedDownload
        ? 'Blocked: Suspected web download / stock / screenshot without camera EXIF. Please take a real camera photo.'
        : 'Camera EXIF timestamp missing — accepted with Officer verification warning (within 24h file time).',
    };
  }

  const roundedAge = ageHours !== null && ageHours >= 0 ? `${ageHours}h` : 'just now';
  return {
    allowed: !suspectedDownload,
    freshness: 'fresh',
    ageHours,
    capturedAtIso: effectiveTimestamp ? new Date(effectiveTimestamp).toISOString() : null,
    cameraLabel,
    exifMissing: false,
    suspectedDownload,
    warnings,
    summary: suspectedDownload
      ? 'Blocked: Photo flagged as suspected stock/edited file.'
      : `Fresh camera photo verified (${roundedAge} old${cameraLabel ? ` · ${cameraLabel}` : ''}, within ${maxHours}h limit).`,
  };
}
