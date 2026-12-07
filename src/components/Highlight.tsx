import { splitHighlight } from '../lib/words';

export function Highlight({ text, word }: { text: string; word: string }) {
  const parts = splitHighlight(text, word);
  return (
    <>
      {parts.map((p, i) => (p.hit ? <mark key={i}>{p.text}</mark> : <span key={i}>{p.text}</span>))}
    </>
  );
}
