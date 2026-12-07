import { useEffect, useRef, useState } from 'react';
import { Icon } from './Icon';

/** Kendi sesini kaydedip geri dinleme (cihazda kalır, hiçbir yere gönderilmez). */
export function VoiceRecorder() {
  const supported = typeof window !== 'undefined' && 'MediaRecorder' in window && !!navigator.mediaDevices?.getUserMedia;
  const [state, setState] = useState<'idle' | 'rec' | 'ready'>('idle');
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState('');
  const rec = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);

  useEffect(
    () => () => {
      stream.current?.getTracks().forEach((t) => t.stop());
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );

  if (!supported) return null;

  const start = async () => {
    setError('');
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.current = s;
      const chunks: Blob[] = [];
      const mr = new MediaRecorder(s);
      mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      mr.onstop = () => {
        s.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: mr.mimeType || 'audio/mp4' });
        setUrl((old) => {
          if (old) URL.revokeObjectURL(old);
          return URL.createObjectURL(blob);
        });
        setState('ready');
      };
      rec.current = mr;
      mr.start();
      setState('rec');
    } catch (e) {
      const name = (e as DOMException)?.name;
      setError(
        name === 'NotAllowedError'
          ? 'Mikrofon izni verilmedi. Ayarlardan bu siteye mikrofon izni verebilirsin.'
          : 'Mikrofon açılamadı.',
      );
      setState('idle');
    }
  };

  const stop = () => rec.current?.state === 'recording' && rec.current.stop();

  return (
    <div className="recorder">
      <div className="recorder-row">
        {state === 'rec' ? (
          <button type="button" className="btn btn-ghost is-rec" onClick={stop}>
            <span className="rec-dot" /> Kaydı bitir
          </button>
        ) : (
          <button type="button" className="btn btn-ghost" onClick={start}>
            <Icon name="mic" size={18} /> {state === 'ready' ? 'Yeniden kaydet' : 'Sesini kaydet'}
          </button>
        )}
        {url && state === 'ready' && <audio src={url} controls preload="auto" />}
      </div>
      {error && <p className="error small">{error}</p>}
    </div>
  );
}
