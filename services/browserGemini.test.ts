import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '../lib/errors';
import { getVisitorKey, isPlausibleKey, setVisitorKey } from '../lib/visitorKey';
import { browserAi, checkKey } from './browserGemini';
import { generateEmail } from './geminiService';
import type { ApplicantProfile, TargetCompany } from '../types';

// Sahte anahtar: gerçek biçime benzer, hiçbir hesaba ait değil.
const FAKE_KEY = 'AQ.test-ornek-anahtar-0000000000';
const DRAFT = {
  subject: 'Staj başvurusu',
  body: 'Merhaba, staj için başvuruyorum. '.repeat(6).trim(),
};

function draftResponse(): Response {
  return jsonResponse(200, {
    candidates: [{ content: { parts: [{ text: JSON.stringify(DRAFT) }] } }],
  });
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

describe('ziyaretçi anahtarı', () => {
  it('biçimi denetler', () => {
    expect(isPlausibleKey(FAKE_KEY)).toBe(true);
    expect(isPlausibleKey('AIza' + 'x'.repeat(35))).toBe(true);
    expect(isPlausibleKey('sk-abc')).toBe(false);
    expect(isPlausibleKey('AQ.kisa')).toBe(false);
    expect(isPlausibleKey('AQ.bosluk iceren anahtar 00000000')).toBe(false);
  });

  it('yalnız sessionStorage alanında durur, localStorage alanına yazılmaz', () => {
    setVisitorKey(FAKE_KEY);
    expect(getVisitorKey()).toBe(FAKE_KEY);
    expect(JSON.stringify({ ...localStorage })).not.toContain(FAKE_KEY);
    setVisitorKey(null);
    expect(getVisitorKey()).toBe('');
  });
});

describe('tarayıcıdan Gemini çağrısı', () => {
  it('anahtarı adrese değil başlığa koyar, yanıtı şemayla doğrular', async () => {
    const fetchMock = vi.fn(async () => draftResponse());
    vi.stubGlobal('fetch', fetchMock);

    const out = await browserAi(FAKE_KEY, {
      action: 'draft-email',
      profile: {
        fullName: 'Deniz Aksoy',
        university: 'ODTÜ',
        department: 'Bilgisayar',
        specialty: 'Frontend',
        keySkill: 'React',
        startDate: 'Şubat',
        tone: 'formal',
        hasAttachment: false,
      },
      company: { name: 'Kuzgun Yazılım' },
    });

    expect(out).toEqual(DRAFT);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(
      /^https:\/\/generativelanguage\.googleapis\.com\/v1beta\/models\/.+:generateContent$/,
    );
    expect(url).not.toContain(FAKE_KEY);
    expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe(FAKE_KEY);
  });

  it('geçersiz anahtarı INVALID_KEY, sınırı RATE_LIMITED olarak bildirir', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse(400, {
          error: { message: 'API key not valid. Please pass a valid API key.' },
        }),
      ),
    );
    await expect(checkKey(FAKE_KEY)).rejects.toMatchObject({ code: 'INVALID_KEY' });

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse(429, { error: { message: 'quota' } })),
    );
    const err = await checkKey(FAKE_KEY).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AppError);
    expect((err as AppError).code).toBe('RATE_LIMITED');
    expect((err as AppError).message).not.toContain(FAKE_KEY);
  });

  it('demo kipinde anahtar yoksa ağ kullanılmaz, varsa Gemini çağrılır', async () => {
    const fetchMock = vi.fn(async () => draftResponse());
    vi.stubGlobal('fetch', fetchMock);
    const profile = {
      fullName: 'Deniz Aksoy',
      specialty: 'Frontend',
      keySkill: 'React',
      tone: 'formal',
    } as ApplicantProfile;
    const company = { name: 'Kuzgun Yazılım' } as TargetCompany;

    const demo = await generateEmail(profile, company, false);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(demo.subject).toContain('Deniz Aksoy');

    setVisitorKey(FAKE_KEY);
    const real = await generateEmail(profile, company, false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(real).toEqual(DRAFT);
  });
});
