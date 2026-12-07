import { useApp } from '../lib/store';
import { speak, ttsSupported, useIsSpeaking } from '../lib/tts';
import { Icon } from './Icon';

interface Props {
  text: string;
  label?: string;
  rate?: number;
  variant?: 'icon' | 'pill';
  className?: string;
}

/** Metni seslendiren buton. speak() doğrudan tıklama içinden çağrılır (iOS gereği). */
export function SpeakButton({ text, label = 'Dinle', rate, variant = 'icon', className = '' }: Props) {
  const { settings } = useApp();
  const key = `${text}@${rate ?? settings.rate}`;
  const active = useIsSpeaking(key);
  if (!ttsSupported) return null;
  const onClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    speak(text, { rate: rate ?? settings.rate, accent: settings.accent, voiceURI: settings.voiceURI, key });
  };
  if (variant === 'pill') {
    return (
      <button type="button" className={`btn btn-ghost pill ${active ? 'is-active' : ''} ${className}`} onClick={onClick} aria-pressed={active}>
        <Icon name={active ? 'stop' : 'speaker'} size={18} />
        <span>{active ? 'Durdur' : label}</span>
      </button>
    );
  }
  return (
    <button
      type="button"
      className={`icon-btn speak ${active ? 'is-active' : ''} ${className}`}
      onClick={onClick}
      aria-label={active ? 'Durdur' : label}
      title={label}
    >
      <Icon name={active ? 'stop' : 'speaker'} />
    </button>
  );
}
