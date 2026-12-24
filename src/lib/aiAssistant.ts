import { EMERGENCY_TYPES, ISSUE_TYPES, KARACHI_AREAS, PAKISTAN_CITIES } from './karachi';
import { getConfiguredGeminiPhotoModel } from './photoVerify';
import type { IssueType } from './types';

export interface AiExtractedDraft {
  type: IssueType;
  city: string;
  area: string;
  title: string;
  landmark: string;
  description: string;
  isEmergency: boolean;
}

export interface AiAssistantResult {
  reply: string;
  draft: AiExtractedDraft;
  authenticityVerdict?: 'Likely genuine' | 'Needs officer check' | 'Suspected stock/AI/screenshot';
  authenticityNote?: string;
  providerStatus: 'gemini' | 'local_fallback' | 'rate_limited';
  model: string;
}

let assistantCooldownUntilMs = 0;

export function clearAiAssistantStateForTests(): void {
  assistantCooldownUntilMs = 0;
}

/**
 * Deterministic Roman-Urdu / Hinglish / English civic report parser.
 * Used as an immediate fallback whenever GEMINI_API_KEY is unconfigured,
 * offline, or rate-limited (HTTP 429).
 */
export function parseCivicReportLocally(params: {
  message: string;
  currentCity?: string;
  currentArea?: string;
}): AiExtractedDraft {
  const text = (params.message || '').trim();
  const lower = text.toLowerCase();

  let type: IssueType = 'Garbage pile';
  if (/(aag|fire|dhuan|smoke|jal\s*rah|cylinder|blast)/i.test(lower)) {
    type = 'Fire incident';
  } else if (/(ambulance|zakhmi|injured|accident|behosh|emergency|hospital|heart|medical)/i.test(lower)) {
    type = 'Ambulance request';
  } else if (/(pipe|leak|leaking|phat|toot|supply\s*line|paani\s*beh)/i.test(lower)) {
    type = 'Water leak';
  } else if (/(jama\s*paani|standing\s*water|ganda\s*paani|sewer|gutter|naali|drain|rainwater|barish)/i.test(lower)) {
    type = 'Standing water';
  } else if (/(kachra|koora|garbage|trash|waste|bin|dump|gandagi|safai)/i.test(lower)) {
    type = 'Garbage pile';
  }

  let detectedCity =
    params.currentCity && params.currentCity !== 'All Pakistan' ? params.currentCity : 'Karachi';
  for (const c of PAKISTAN_CITIES) {
    if (lower.includes(c.toLowerCase())) {
      detectedCity = c;
      break;
    }
  }

  let detectedArea =
    params.currentArea && params.currentArea !== 'All areas' ? params.currentArea : '';
  for (const a of KARACHI_AREAS) {
    const tokens = a.name
      .toLowerCase()
      .split(/[&/,]+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 3);
    if (tokens.some((tok) => lower.includes(tok))) {
      detectedArea = a.name;
      detectedCity = a.city;
      break;
    }
  }
  if (!detectedArea) {
    const cityDefault = KARACHI_AREAS.find(
      (a) => a.city.toLowerCase() === detectedCity.toLowerCase()
    );
    detectedArea = cityDefault?.name || detectedCity;
  }

  // Extract a concise title and landmark hint
  const cleanSnippet = text.replace(/\s+/g, ' ').slice(0, 95);
  const title =
    cleanSnippet.length >= 8
      ? cleanSnippet
      : type === 'Garbage pile'
        ? `Garbage pile reported in ${detectedArea}`
        : type === 'Water leak'
          ? `Water pipe leak in ${detectedArea}`
          : type === 'Standing water'
            ? `Standing water in ${detectedArea}`
            : `${type} in ${detectedArea}`;

  const landmarkMatch = text.match(
    /(?:near|paas|ke\s*paas|ke\s*samne|ke\s*bahar|opp|opposite|block\s*[a-z0-9-]+|sector\s*[a-z0-9-]+|masjid[^,.]*|gate[^,.]*|market[^,.]*|chowk[^,.]*|road[^,.]*)/i
  );
  const landmark = landmarkMatch ? landmarkMatch[0].trim().slice(0, 80) : '';

  return {
    type,
    city: detectedCity,
    area: detectedArea,
    title,
    landmark,
    description: text.slice(0, 350),
    isEmergency: EMERGENCY_TYPES.includes(type),
  };
}

export async function runAiReportAssistant(params: {
  message: string;
  currentCity?: string;
  currentArea?: string;
  photo?: string;
  authenticitySummary?: string;
  apiKey?: string;
  model?: string;
  fetchImpl?: typeof fetch;
  nowMs?: number;
}): Promise<AiAssistantResult> {
  const model = getConfiguredGeminiPhotoModel(params.model);
  const apiKey = (params.apiKey ?? process.env.GEMINI_API_KEY ?? '').trim();
  const fetchImpl = params.fetchImpl ?? fetch;
  const now = params.nowMs ?? Date.now();

  const fallbackDraft = parseCivicReportLocally({
    message: params.message,
    currentCity: params.currentCity,
    currentArea: params.currentArea,
  });

  const buildFallbackReply = (d: AiExtractedDraft) =>
    d.isEmergency
      ? `Yeh emergency (${d.type}) lag rahi hai! Foran neeche diye gaye button se ${d.type === 'Fire incident' ? 'Fire Brigade (16 / 1122)' : 'Ambulance (1122 / 115)'} par call karein. Maine optional incident draft bhi ${d.area}, ${d.city} ke liye tayyar kar diya hai.`
      : `Maine aapki baat samajh kar "${d.type}" report ka draft (${d.area}, ${d.city}) tayyar kar diya hai. Neeche "Form mein bharein" par click karke map pin aur photo confirm karein.`;

  if (!apiKey) {
    return {
      reply: buildFallbackReply(fallbackDraft),
      draft: fallbackDraft,
      authenticityVerdict: params.photo ? 'Needs officer check' : undefined,
      authenticityNote: params.authenticitySummary || undefined,
      providerStatus: 'local_fallback',
      model,
    };
  }

  if (assistantCooldownUntilMs > now) {
    return {
      reply: `${buildFallbackReply(fallbackDraft)} (AI free-tier cooldown active — local parser used.)`,
      draft: fallbackDraft,
      authenticityVerdict: params.photo ? 'Needs officer check' : undefined,
      authenticityNote: params.authenticitySummary || undefined,
      providerStatus: 'rate_limited',
      model,
    };
  }

  const prompt = `You are the Masail-e-Pakistan AI Civic Report Assistant.
The user may write or speak in Roman Urdu (Hinglish), Urdu, or English.
Current selected city: "${params.currentCity || 'Karachi'}", area: "${params.currentArea || 'All areas'}".
Client photo metadata/freshness note: "${params.authenticitySummary || 'No photo attached'}".
User message: "${params.message.slice(0, 600)}".

Extract a structured civic report and reply concisely in friendly Roman Urdu (Hinglish).
If a photo is attached, also check whether it matches the civic issue and looks like a genuine smartphone photo vs a stock photo/screenshot/AI-generated image.
Respond with strict JSON only:
{
  "reply": "Short helpful Hinglish response (1-2 sentences)",
  "type": "Garbage pile" | "Standing water" | "Water leak" | "Fire incident" | "Ambulance request",
  "city": "Pakistan city name",
  "area": "Neighbourhood/sector/area name",
  "title": "Short report title (max 100 chars)",
  "landmark": "Nearest street/masjid/gate/market landmark if mentioned, else empty string",
  "description": "Clean concise summary of the issue",
  "authenticityVerdict": "Likely genuine" | "Needs officer check" | "Suspected stock/AI/screenshot",
  "authenticityNote": "Concise visual note if photo attached, else empty string"
}`;

  const parts: Array<Record<string, unknown>> = [{ text: prompt }];
  if (params.photo) {
    const match = params.photo.match(/^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i);
    if (match) {
      parts.push({ inline_data: { mime_type: match[1], data: match[2] } });
    }
  }

  let response: Response;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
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
          contents: [{ parts }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
      }
    );
    clearTimeout(timer);
  } catch {
    return {
      reply: buildFallbackReply(fallbackDraft),
      draft: fallbackDraft,
      authenticityVerdict: params.photo ? 'Needs officer check' : undefined,
      authenticityNote: params.authenticitySummary || undefined,
      providerStatus: 'local_fallback',
      model,
    };
  }

  if (response.status === 429) {
    assistantCooldownUntilMs = now + 60_000;
    return {
      reply: `${buildFallbackReply(fallbackDraft)} (AI rate limit reached — local parser used.)`,
      draft: fallbackDraft,
      authenticityVerdict: params.photo ? 'Needs officer check' : undefined,
      authenticityNote: params.authenticitySummary || undefined,
      providerStatus: 'rate_limited',
      model,
    };
  }

  if (!response.ok) {
    return {
      reply: buildFallbackReply(fallbackDraft),
      draft: fallbackDraft,
      authenticityVerdict: params.photo ? 'Needs officer check' : undefined,
      authenticityNote: params.authenticitySummary || undefined,
      providerStatus: 'local_fallback',
      model,
    };
  }

  try {
    const json = (await response.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    const parsed = JSON.parse(rawText) as Partial<AiExtractedDraft> & {
      reply?: string;
      authenticityVerdict?: AiAssistantResult['authenticityVerdict'];
      authenticityNote?: string;
    };

    const validType =
      parsed.type && ISSUE_TYPES.includes(parsed.type) ? parsed.type : fallbackDraft.type;

    const draft: AiExtractedDraft = {
      type: validType,
      city: (parsed.city || fallbackDraft.city).trim().slice(0, 60),
      area: (parsed.area || fallbackDraft.area).trim().slice(0, 80),
      title: (parsed.title || fallbackDraft.title).trim().slice(0, 120),
      landmark: (parsed.landmark || fallbackDraft.landmark).trim().slice(0, 100),
      description: (parsed.description || fallbackDraft.description).trim().slice(0, 400),
      isEmergency: EMERGENCY_TYPES.includes(validType),
    };

    return {
      reply: (parsed.reply || buildFallbackReply(draft)).trim(),
      draft,
      authenticityVerdict: params.photo ? parsed.authenticityVerdict || 'Needs officer check' : undefined,
      authenticityNote: params.photo
        ? parsed.authenticityNote || params.authenticitySummary || ''
        : undefined,
      providerStatus: 'gemini',
      model,
    };
  } catch {
    return {
      reply: buildFallbackReply(fallbackDraft),
      draft: fallbackDraft,
      authenticityVerdict: params.photo ? 'Needs officer check' : undefined,
      authenticityNote: params.authenticitySummary || undefined,
      providerStatus: 'local_fallback',
      model,
    };
  }
}
