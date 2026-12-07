import { useEffect, useSyncExternalStore } from 'react';
import type { Accent } from './storage';

/**
 * speechSynthesis sarmalayıcısı.
 * - Sesler bazı tarayıcılarda asenkron yüklenir (voiceschanged).
 * - iOS: konuşma bir kullanıcı etkileşiminden (tıklama) başlatılmalı; bu yüzden
 *   speak() her zaman doğrudan onClick içinden çağrılır.
 * - Chrome: utterance çöp toplayıcıya gidip "onend" kaybolmasın diye referans tutulur.
 */

export const ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;

let voices: SpeechSynthesisVoice[] = [];
const voiceListeners = new Set<() => void>();

function loadVoices() {
  if (!ttsSupported) return;
  const all = window.speechSynthesis.getVoices();
  const en = all.filter((v) => v.lang.toLowerCase().replace('_', '-').startsWith('en'));
  if (en.length !== voices.length || en.some((v, i) => v !== voices[i])) {
    voices = en;
    voiceListeners.forEach((l) => l());
  }
}

if (ttsSupported) {
  loadVoices();
  window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
  // Bazı tarayıcılar voiceschanged tetiklemez: birkaç kez yokla.
  let tries = 0;
  const poll = window.setInterval(() => {
    loadVoices();
    if (voices.length > 0 || ++tries > 20) window.clearInterval(poll);
  }, 250);
}

export function useVoices(): SpeechSynthesisVoice[] {
  return useSyncExternalStore(
    (l) => {
      voiceListeners.add(l);
      return () => voiceListeners.delete(l);
    },
    () => voices,
  );
}

const QUALITY_HINTS = ['natural', 'neural', 'premium', 'enhanced', 'google', 'samantha', 'daniel', 'serena', 'karen', 'moira', 'arthur'];

function scoreVoice(v: SpeechSynthesisVoice, accent: Accent): number {
  const lang = v.lang.replace('_', '-');
  let s = 0;
  if (lang === accent) s += 10;
  else if (lang.startsWith('en')) s += 3;
  const name = v.name.toLowerCase();
  QUALITY_HINTS.forEach((h, i) => {
    if (name.includes(h)) s += 5 - i * 0.2;
  });
  if (v.localService) s += 1; // çevrimdışı çalışır
  if (/novelty|whisper|bad news|bells|bubbles|cellos|zarvox|trinoids|boing|albert|jester|organ|superstar|wobble|good news|hysterical|bahh/i.test(v.name)) s -= 50;
  return s;
}

export function pickVoice(accent: Accent, voiceURI: string | null): SpeechSynthesisVoice | null {
  if (!voices.length) loadVoices();
  if (voiceURI) {
    const exact = voices.find((v) => v.voiceURI === voiceURI);
    if (exact) return exact;
  }
  let best: SpeechSynthesisVoice | null = null;
  let bestScore = -Infinity;
  for (const v of voices) {
    const sc = scoreVoice(v, accent);
    if (sc > bestScore) {
      best = v;
      bestScore = sc;
    }
  }
  return best;
}

export function accentsAvailable(): Accent[] {
  const set = new Set<Accent>();
  for (const v of voices) {
    const l = v.lang.replace('_', '-');
    if (l === 'en-US') set.add('en-US');
    if (l === 'en-GB') set.add('en-GB');
  }
  return [...set];
}

/* ---------- konuşma durumu ---------- */

let speakingKey: string | null = null;
const speakListeners = new Set<() => void>();
let current: SpeechSynthesisUtterance | null = null;

function setSpeaking(k: string | null) {
  speakingKey = k;
  speakListeners.forEach((l) => l());
}

export function useSpeakingKey(): string | null {
  return useSyncExternalStore(
    (l) => {
      speakListeners.add(l);
      return () => speakListeners.delete(l);
    },
    () => speakingKey,
  );
}

export interface SpeakOptions {
  rate?: number;
  accent?: Accent;
  voiceURI?: string | null;
  key?: string;
}

export function speak(text: string, opts: SpeakOptions = {}): boolean {
  if (!ttsSupported || !text) return false;
  const synth = window.speechSynthesis;
  const key = opts.key ?? text;
  if (speakingKey === key && (synth.speaking || synth.pending)) {
    stopSpeaking();
    return true;
  }
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const voice = pickVoice(opts.accent ?? 'en-GB', opts.voiceURI ?? null);
  if (voice) {
    u.voice = voice;
    u.lang = voice.lang;
  } else {
    u.lang = opts.accent ?? 'en-GB';
  }
  u.rate = opts.rate ?? 1;
  u.pitch = 1;
  u.onend = u.onerror = () => {
    if (current === u) {
      current = null;
      setSpeaking(null);
    }
  };
  current = u;
  setSpeaking(key);
  // iOS Safari bazen duraklatılmış kalır.
  if (synth.paused) synth.resume();
  synth.speak(u);
  return true;
}

export function stopSpeaking() {
  if (!ttsSupported) return;
  window.speechSynthesis.cancel();
  current = null;
  setSpeaking(null);
}

/** Ekrandan çıkınca konuşmayı durdurur. */
export function useStopSpeakingOnUnmount() {
  useEffect(() => () => stopSpeaking(), []);
}

/** Bir öğe şu an konuşuluyor mu? */
export function useIsSpeaking(key: string): boolean {
  return useSpeakingKey() === key;
}
