import { createHash } from 'node:crypto';

/**
 * gemini-2.0-flash is scheduled for shutdown June 1, 2026 per Google AI Studio deprecations.
 * Defaulting to gemini-3.5-flash-lite for free-tier hackathon quota conservation
 * (15 RPM / 500 RPD vs gemini-3.6-flash's 5 RPM / 20 RPD), configurable via GEMINI_PHOTO_MODEL.
 * Note: Mocked unit tests verify protocol & error handling only, NOT real-world photo accuracy.
 */
export const DEFAULT_GEMINI_PHOTO_MODEL = 'gemini-3.5-flash-lite';

export interface PhotoVerifyResult {
  verdict: string;
  reason: string;
  recyclingTip: string;
  authenticityVerdict: 'Likely genuine' | 'Needs officer check' | 'Suspected stock/AI/screenshot';
  authenticityNote: string;
  model: string;
  providerStatus: 'unconfigured' | 'ok' | 'cached' | 'rate_limited' | 'unavailable';
}

const PHOTO_CACHE_TTL_MS = 30 * 60 * 1000;
const RATE_LIMIT_COOLDOWN_MS = 60 * 1000;

const photoCache = new Map<string, { result: PhotoVerifyResult; expiresAt: number }>();
let rateLimitedUntilMs = 0;

export function clearPhotoVerifyStateForTests(): void {
  photoCache.clear();
  rateLimitedUntilMs = 0;
}

export function getConfiguredGeminiPhotoModel(envModel?: string): string {
  const candidate = (envModel || process.env.GEMINI_PHOTO_MODEL || '').trim();
  return candidate || DEFAULT_GEMINI_PHOTO_MODEL;
}

export async function verifyCivicPhoto(params: {
  photo?: string;
  type?: string;
  title?: string;
  authenticitySummary?: string;
  apiKey?: string;
  model?: string;
  fetchImpl?: typeof fetch;
  nowMs?: number;
}): Promise<PhotoVerifyResult> {
  const model = getConfiguredGeminiPhotoModel(params.model);
  const apiKey = (params.apiKey ?? process.env.GEMINI_API_KEY ?? '').trim();
  const photo = params.photo || '';
  const type = params.type || 'Unknown';
  const title = params.title || '';
  const authenticitySummary = (params.authenticitySummary || '').trim();
  const fetchImpl = params.fetchImpl ?? fetch;
  const now = params.nowMs ?? Date.now();

  if (!apiKey || !photo) {
    return {
      verdict: 'Pending review',
      reason: apiKey
        ? 'No photo provided for automated review.'
        : 'Gemini API key not configured — ticket saved for manual officer review.',
      recyclingTip:
        type === 'Garbage pile'
          ? 'Tip: Separate dry cardboard, plastic bottles and organic waste when collecting.'
          : '',
      authenticityVerdict: 'Needs officer check',
      authenticityNote:
        authenticitySummary ||
        'Automated AI authenticity check skipped (key unconfigured) — Officer Desk will verify.',
      model,
      providerStatus: 'unconfigured',
    };
  }

  const match = photo.match(/^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i);
  if (!match) {
    return {
      verdict: 'Pending review',
      reason: 'Unsupported photo format for automated review.',
      recyclingTip: '',
      authenticityVerdict: 'Needs officer check',
      authenticityNote: 'Unsupported photo format.',
      model,
      providerStatus: 'unavailable',
    };
  }

  // Conserve free-tier quota: cache identical photo+type checks in memory
  const cacheKey = createHash('sha256')
    .update(`${model}|${type}|${title.trim().toLowerCase()}|${match[2]}`)
    .digest('hex');

  const cached = photoCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return {
      ...cached.result,
      providerStatus: 'cached',
    };
  }

  // Conserve quota during active 429 cooldown window
  if (rateLimitedUntilMs > now) {
    return {
      verdict: 'Pending review',
      reason: 'AI photo quota cooldown active — ticket saved for manual officer review.',
      recyclingTip: '',
      authenticityVerdict: 'Needs officer check',
      authenticityNote: authenticitySummary || 'AI quota cooldown active — manual review required.',
      model,
      providerStatus: 'rate_limited',
    };
  }

  const prompt = `You are a civic photo triage & authenticity assistant for Masail-e-Pakistan.
Issue type selected: "${type}".
User description: "${title}".
Client EXIF/freshness note: "${authenticitySummary || 'None'}".
Inspect only visible evidence in the image. Also check for obvious watermarks, stock-photo overlays, phone screenshots, or synthetic AI artifacts. Respond with compact JSON only:
{
  "verdict": "Issue visible" | "Photo unclear" | "Does not match description",
  "reason": "One concise sentence based only on visible evidence",
  "authenticityVerdict": "Likely genuine" | "Needs officer check" | "Suspected stock/AI/screenshot",
  "authenticityNote": "One concise sentence on whether this looks like a genuine on-site camera photo or a screenshot/stock/AI image",
  "recyclingTip": "Short practical sorting/recycling tip if garbage is visible, else empty string"
}`;

  let response: Response;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    // Pass API key via x-goog-api-key header instead of URL query string so it never appears in URL logs
    response = await fetchImpl(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                { inline_data: { mime_type: match[1], data: match[2] } },
              ],
            },
          ],
          generationConfig: { responseMimeType: 'application/json' },
        }),
      }
    );
    clearTimeout(timer);
  } catch {
    return {
      verdict: 'Pending review',
      reason: 'AI photo service unreachable — ticket saved for manual officer review.',
      recyclingTip: '',
      authenticityVerdict: 'Needs officer check',
      authenticityNote: authenticitySummary || 'AI service unreachable.',
      model,
      providerStatus: 'unavailable',
    };
  }

  if (response.status === 429) {
    rateLimitedUntilMs = now + RATE_LIMIT_COOLDOWN_MS;
    return {
      verdict: 'Pending review',
      reason: 'AI photo free-tier rate limit reached (HTTP 429) — saved for manual officer review.',
      recyclingTip: '',
      authenticityVerdict: 'Needs officer check',
      authenticityNote: authenticitySummary || 'AI rate limit reached — Officer review required.',
      model,
      providerStatus: 'rate_limited',
    };
  }

  if (!response.ok) {
    return {
      verdict: 'Pending review',
      reason: `AI photo service unavailable (HTTP ${response.status}) — saved for manual officer review.`,
      recyclingTip: '',
      authenticityVerdict: 'Needs officer check',
      authenticityNote: authenticitySummary || 'AI service unavailable.',
      model,
      providerStatus: 'unavailable',
    };
  }

  try {
    const json = (await response.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    const parsed = JSON.parse(rawText) as {
      verdict?: string;
      reason?: string;
      authenticityVerdict?: PhotoVerifyResult['authenticityVerdict'];
      authenticityNote?: string;
      recyclingTip?: string;
    };

    const validAuthVerdicts = [
      'Likely genuine',
      'Needs officer check',
      'Suspected stock/AI/screenshot',
    ] as const;
    const authVerdict =
      parsed.authenticityVerdict && validAuthVerdicts.includes(parsed.authenticityVerdict)
        ? parsed.authenticityVerdict
        : 'Needs officer check';

    const result: PhotoVerifyResult = {
      verdict: parsed.verdict || 'Pending review',
      reason: parsed.reason || 'Automated photo check completed.',
      recyclingTip: parsed.recyclingTip || '',
      authenticityVerdict: authVerdict,
      authenticityNote:
        parsed.authenticityNote || authenticitySummary || 'Automated visual check completed.',
      model,
      providerStatus: 'ok',
    };
    photoCache.set(cacheKey, { result, expiresAt: now + PHOTO_CACHE_TTL_MS });
    return result;
  } catch {
    return {
      verdict: 'Pending review',
      reason: 'Could not parse AI photo response — ticket saved for manual officer review.',
      recyclingTip: '',
      authenticityVerdict: 'Needs officer check',
      authenticityNote: authenticitySummary || 'AI response parse error.',
      model,
      providerStatus: 'unavailable',
    };
  }
}
