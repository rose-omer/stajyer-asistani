import { useSyncExternalStore } from 'react';

/**
 * Ziyaretçinin kendi Gemini API anahtarı. Yalnız bu sekmenin sessionStorage alanında
 * kalır: sekme kapanınca silinir. Sunucuya, localStorage'a ve günlüğe yazılmaz.
 */
const STORAGE_KEY = 'stajyer_visitor_gemini_key';

export const API_KEY_URL = 'https://aistudio.google.com/api-keys';
export const RATE_LIMITS_URL = 'https://ai.google.dev/gemini-api/docs/rate-limits';

/** AI Studio anahtarı: yeni biçim `AQ.` ya da eski biçim `AIza` ile başlar, boşluk içermez. */
export function isPlausibleKey(value: string): boolean {
  const v = value.trim();
  return /^(AIza|AQ\.)[0-9A-Za-z._-]{20,}$/.test(v);
}

const listeners = new Set<() => void>();

function read(): string {
  try {
    return sessionStorage.getItem(STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

export function getVisitorKey(): string {
  return read();
}

export function setVisitorKey(value: string | null): void {
  try {
    if (value) sessionStorage.setItem(STORAGE_KEY, value.trim());
    else sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Engelli depoda anahtar tutulamaz; demo yanıtı sürer.
  }
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** Anahtar var mı? Değerin kendisi bileşenlere dağıtılmaz. */
export function useHasVisitorKey(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => read() !== '',
    () => false,
  );
}
