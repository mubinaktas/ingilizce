import type { Word } from '../types';
import { posLabel, topicLabel } from '../lib/words';
import { Highlight } from './Highlight';
import { Icon } from './Icon';
import { SpeakButton } from './SpeakButton';

interface Props {
  word: Word;
  flipped: boolean;
  onFlip: () => void;
}

export function WordFront({ word }: { word: Word }) {
  return (
    <div className="card-front-inner">
      <div className="card-kicker">
        <span className={`lvl lvl-${word.level}`}>{word.level}</span>
        {word.topic !== 'general' && <> {topicLabel(word.topic)}</>}
      </div>
      <h2 className="card-word" lang="en">{word.word}</h2>
      <div className="card-meta">
        <span className="pos">{posLabel(word.partOfSpeech)}</span>
        {word.ipa && <span className="ipa" lang="en">/{word.ipa}/</span>}
      </div>
      <SpeakButton text={word.word} label="Kelimeyi dinle" className="speak-lg" />
    </div>
  );
}

export function WordBack({ word, compact = false }: { word: Word; compact?: boolean }) {
  return (
    <div className="card-back-inner">
      {!compact && (
        <div className="back-head">
          <div>
            <div className="back-word" lang="en">{word.word}</div>
            <div className="card-meta small">
              <span className="pos">{posLabel(word.partOfSpeech)}</span>
              {word.ipa && <span className="ipa" lang="en">/{word.ipa}/</span>}
            </div>
          </div>
          <SpeakButton text={word.word} label="Kelimeyi dinle" />
        </div>
      )}
      {word.definitionTr ? (
        <p className="meaning-tr">{word.definitionTr}</p>
      ) : (
        <p className="meaning-tr muted-tr">Türkçe karşılık kaynaklarda yok</p>
      )}
      {word.definitionEn && <p className="definition-en" lang="en">{word.definitionEn}</p>}
      {word.definitionEn2 && <p className="definition-en definition-en2" lang="en">{word.definitionEn2}</p>}
      {word.exampleSentence && (
        <figure className="example">
          <blockquote lang="en">
            <Highlight text={word.exampleSentence} word={word.word} />
          </blockquote>
          {word.exampleTr && <p className="example-tr">{word.exampleTr}</p>}
          <figcaption>
            {word.sourceUrl ? (
              <a href={word.sourceUrl} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>
                {word.sourceName || 'Kaynak'}{word.sourceLicense ? ` · ${word.sourceLicense}` : ''} <Icon name="external" size={13} />
              </a>
            ) : (
              <span>{word.sourceName}</span>
            )}
            <SpeakButton text={word.exampleSentence} label="Cümleyi dinle" variant="pill" />
          </figcaption>
        </figure>
      )}
      {(word.synonyms.length > 0 || word.antonyms.length > 0) && (
        <dl className="nyms">
          {word.synonyms.length > 0 && (
            <div>
              <dt>Eş anlamlı</dt>
              <dd lang="en">{word.synonyms.join(', ')}</dd>
            </div>
          )}
          {word.antonyms.length > 0 && (
            <div>
              <dt>Zıt anlamlı</dt>
              <dd lang="en">{word.antonyms.join(', ')}</dd>
            </div>
          )}
        </dl>
      )}
    </div>
  );
}

/** 3B çevrilebilir kart. İki yüz aynı grid hücresinde durur; yükseklik büyük olana göre ayarlanır. */
export function WordCard({ word, flipped, onFlip }: Props) {
  return (
    <div
      className={`flip ${flipped ? 'is-flipped' : ''}`}
      onClick={onFlip}
      role="button"
      tabIndex={0}
      aria-label={flipped ? 'Kartın ön yüzüne dön' : 'Kartı çevir, anlamını gör'}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === 'Enter') {
          e.preventDefault();
          onFlip();
        }
      }}
    >
      <div className="flip-inner">
        <div className="face face-front" aria-hidden={flipped}>
          <WordFront word={word} />
          <div className="flip-hint">
            <Icon name="flip" size={16} /> Anlamı görmek için dokun
          </div>
        </div>
        <div className="face face-back" aria-hidden={!flipped}>
          <WordBack word={word} />
        </div>
      </div>
    </div>
  );
}
