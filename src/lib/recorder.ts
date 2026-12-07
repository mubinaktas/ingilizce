import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Mikrofon kaydı (MediaRecorder) + Gemini'ye göndermek için WAV'a çevirme.
 * Android Chrome webm/opus, iOS Safari mp4/aac üretir; her iki tarayıcı da kendi
 * ürettiği biçimi decodeAudioData ile çözebildiği için sesi 16 kHz mono WAV'a
 * çeviriyoruz (Gemini'nin kesin desteklediği biçim, ~32 KB/sn). Çözülemezse
 * orijinal kayıt uygun MIME türüyle gönderilir.
 */

export const micSupported = () =>
  typeof window !== 'undefined' && 'MediaRecorder' in window && !!navigator.mediaDevices?.getUserMedia;

export interface Recording {
  blob: Blob;
  mimeType: string;
  base64: string;
  durationMs: number;
  url: string;
}

const MAX_MS = 60_000;

function pickMime(): string | undefined {
  const cands = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
  for (const c of cands) {
    try {
      if (MediaRecorder.isTypeSupported?.(c)) return c;
    } catch {
      /* yok say */
    }
  }
  return undefined;
}

function blobToBase64(b: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '');
    r.onerror = () => reject(r.error);
    r.readAsDataURL(b);
  });
}

function encodeWav(samples: Float32Array, rate: number): Blob {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const w = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF');
  v.setUint32(4, 36 + samples.length * 2, true);
  w(8, 'WAVE');
  w(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  w(36, 'data');
  v.setUint32(40, samples.length * 2, true);
  let o = 44;
  for (let i = 0; i < samples.length; i++, o += 2) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([buf], { type: 'audio/wav' });
}

async function toWav(blob: Blob): Promise<Blob | null> {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC || typeof OfflineAudioContext === 'undefined') return null;
    const ctx = new AC();
    const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
    void ctx.close?.();
    const rate = 16000;
    const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(decoded.duration * rate)), rate);
    const src = off.createBufferSource();
    src.buffer = decoded;
    src.connect(off.destination);
    src.start();
    const rendered = await off.startRendering();
    return encodeWav(rendered.getChannelData(0), rate);
  } catch {
    return null;
  }
}

/** Gemini'nin listesindeki MIME türlerine eşle (codecs parametresi atılır). */
function apiMime(m: string): string {
  const base = m.split(';')[0].trim().toLowerCase();
  if (base === 'audio/mp4' || base === 'audio/x-m4a') return 'audio/aac';
  return base || 'audio/webm';
}

export async function prepareRecording(blob: Blob, durationMs: number): Promise<Recording> {
  const wav = await toWav(blob);
  const send = wav ?? blob;
  return {
    blob: send,
    mimeType: wav ? 'audio/wav' : apiMime(blob.type),
    base64: await blobToBase64(send),
    durationMs,
    url: URL.createObjectURL(blob),
  };
}

export function micErrorText(e: unknown): string {
  const name = (e as DOMException)?.name;
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'Mikrofon izni verilmedi. Tarayıcı ya da telefon ayarlarından bu siteye mikrofon izni verip tekrar dene.';
  if (name === 'NotFoundError') return 'Mikrofon bulunamadı.';
  if (name === 'NotReadableError') return 'Mikrofona ulaşılamadı. Başka bir uygulama mikrofonu kullanıyor olabilir.';
  return 'Mikrofon açılamadı.';
}

/** Basit kayıt kancası: start() / stop() → onDone(Recording). */
export function useRecorder(onDone: (r: Recording) => void, onError: (msg: string) => void) {
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const mr = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const t0 = useRef(0);
  const tick = useRef<number | undefined>(undefined);
  const cancelled = useRef(false);
  const cbs = useRef({ onDone, onError });
  useEffect(() => {
    cbs.current = { onDone, onError };
  });

  const cleanup = () => {
    window.clearInterval(tick.current);
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  };

  useEffect(
    () => () => {
      cancelled.current = true;
      if (mr.current?.state === 'recording') mr.current.stop();
      cleanup();
    },
    [],
  );

  const start = useCallback(async () => {
    if (mr.current?.state === 'recording') return;
    cancelled.current = false;
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
      stream.current = s;
      const mime = pickMime();
      const rec = mime ? new MediaRecorder(s, { mimeType: mime }) : new MediaRecorder(s);
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = async () => {
        const dur = Date.now() - t0.current;
        cleanup();
        setRecording(false);
        mr.current = null;
        if (cancelled.current) return;
        const blob = new Blob(chunks, { type: rec.mimeType || mime || 'audio/mp4' });
        if (dur < 500 || blob.size < 1000) {
          cbs.current.onError('Kayıt çok kısa oldu. Mikrofona dokun, konuş, bitince tekrar dokun.');
          return;
        }
        try {
          cbs.current.onDone(await prepareRecording(blob, dur));
        } catch {
          cbs.current.onError('Kayıt işlenemedi. Tekrar dene.');
        }
      };
      mr.current = rec;
      rec.start();
      t0.current = Date.now();
      setElapsed(0);
      setRecording(true);
      tick.current = window.setInterval(() => {
        const ms = Date.now() - t0.current;
        setElapsed(ms);
        if (ms >= MAX_MS && rec.state === 'recording') rec.stop();
      }, 200);
    } catch (e) {
      cleanup();
      setRecording(false);
      cbs.current.onError(micErrorText(e));
    }
  }, []);

  const stop = useCallback(() => {
    if (mr.current?.state === 'recording') mr.current.stop();
  }, []);

  const cancel = useCallback(() => {
    cancelled.current = true;
    if (mr.current?.state === 'recording') mr.current.stop();
    else cleanup();
  }, []);

  return { recording, elapsed, start, stop, cancel, maxMs: MAX_MS };
}
