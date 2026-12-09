import { AppError } from '../lib/errors';
import {
  createHandlers,
  type GenerateFn,
  type GenerateInput,
} from '../supabase/functions/_shared/handlers';
import { DEFAULT_GEMINI_MODEL } from '../supabase/functions/_shared/model';
import { ModelOutputError, type AiRequest } from '../supabase/functions/_shared/schemas';

/**
 * Ziyaretçinin kendi anahtarıyla tarayıcıdan doğrudan Gemini çağrısı.
 * Anahtar yalnız istek başlığında gider; adrese, günlüğe ve hata metnine girmez.
 */
const API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

async function toAppError(res: Response): Promise<AppError> {
  let message = '';
  try {
    const body = (await res.json()) as { error?: { message?: string } };
    message = body.error?.message ?? '';
  } catch {
    // Gövde okunamazsa durum kodu yeterli.
  }
  if (res.status === 401 || res.status === 403 || (res.status === 400 && /api.?key/i.test(message)))
    return new AppError('API anahtarı geçersiz.', 'INVALID_KEY', res.status);
  if (res.status === 429) return new AppError('İstek sınırı aşıldı.', 'RATE_LIMITED', 429);
  return new AppError(`Gemini isteği başarısız (${res.status}).`, 'UPSTREAM_ERROR', res.status);
}

async function post(apiKey: string, body: unknown, signal?: AbortSignal): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/${DEFAULT_GEMINI_MODEL}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify(body),
      signal,
    });
  } catch {
    if (signal?.aborted) throw new AppError('İptal edildi.', 'ABORTED');
    throw new AppError('Gemini servisine ulaşılamadı.', 'NETWORK_ERROR');
  }
  if (!res.ok) throw await toAppError(res);
  return res.json();
}

interface GeminiResponse {
  candidates?: {
    content?: { parts?: { text?: string }[] };
    groundingMetadata?: { groundingChunks?: { web?: { uri?: string } }[] };
  }[];
}

export function makeBrowserGenerate(apiKey: string, signal?: AbortSignal): GenerateFn {
  return async ({ system, parts, jsonSchema, search }: GenerateInput) => {
    const data = (await post(
      apiKey,
      {
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts }],
        ...(search ? { tools: [{ googleSearch: {} }] } : {}),
        ...(jsonSchema
          ? {
              generationConfig: {
                responseMimeType: 'application/json',
                responseJsonSchema: jsonSchema,
              },
            }
          : {}),
      },
      signal,
    )) as GeminiResponse;
    const candidate = data.candidates?.[0];
    const text = (candidate?.content?.parts ?? []).map((p) => p.text ?? '').join('');
    const sources = (candidate?.groundingMetadata?.groundingChunks ?? [])
      .map((c) => c.web?.uri)
      .filter((u): u is string => typeof u === 'string' && u.startsWith('https://'));
    return { text, sources: [...new Set(sources)] };
  };
}

/**
 * Tarayıcı başka sitelerin sayfasını CORS yüzünden okuyamaz.
 * Kaynak sayfa indirilmez; bulunan İK maili "doğrulanmamış aday" olarak kalır.
 */
const noPageFetch = (url: string) => Promise.reject(new Error(`fetch disabled: ${url}`));

export async function browserAi(
  apiKey: string,
  req: AiRequest,
  signal?: AbortSignal,
): Promise<unknown> {
  const handle = createHandlers(makeBrowserGenerate(apiKey, signal), noPageFetch);
  try {
    return await handle(req);
  } catch (error) {
    if (error instanceof ModelOutputError)
      throw new AppError('Model çıktısı geçersiz.', 'MODEL_OUTPUT_INVALID');
    throw error;
  }
}

/** Anahtarı jeton harcamadan dener: model bilgisini okur. */
export async function checkKey(apiKey: string, signal?: AbortSignal): Promise<void> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/${DEFAULT_GEMINI_MODEL}`, {
      headers: { 'x-goog-api-key': apiKey },
      signal,
    });
  } catch {
    throw new AppError('Gemini servisine ulaşılamadı.', 'NETWORK_ERROR');
  }
  if (!res.ok) throw await toAppError(res);
}
