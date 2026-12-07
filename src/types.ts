export type PartOfSpeech =
  | 'noun' | 'verb' | 'adjective' | 'adverb' | 'phrasal verb' | 'preposition' | 'conjunction'
  | 'pronoun' | 'determiner' | 'modal verb' | 'number' | 'interjection' | 'particle';

/** CEFR seviyeleri (A1 → C2). */
export type Level = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

export interface Word {
  id: string;              // lowercase word, spaces -> '-', e.g. "figure-out"
  word: string;
  partOfSpeech: PartOfSpeech;
  definitionEn: string;    // English definition (curated, Wiktionary or Open English WordNet); may be ''
  definitionEn2?: string;  // optional second English sense
  definitionTr: string;    // Turkish meaning(s), comma separated; may be '' when no open source has one
  exampleSentence: string; // short verbatim example (article quote or Tatoeba sentence); '' if none
  exampleTr?: string;      // Turkish translation of the example (Tatoeba)
  sourceName: string;      // e.g. "VOA Learning English", "Tatoeba", "Wiktionary"
  sourceUrl: string;       // article URL, Tatoeba sentence page or Wiktionary entry
  sourceLicense?: string;  // e.g. "CC BY 2.0 FR"
  ipa: string;             // IPA without slashes (British where available), e.g. "əˈtʃiːv"
  synonyms: string[];
  antonyms: string[];
  topic: string;           // curated topic, or "general"
  level: Level;
  posList?: string[];      // all parts of speech of the headword (same word, one entry)
  variants?: string[];     // spelling variants, e.g. ["colour"]
  featured?: boolean;      // hand-curated entry with a real-article example
  rank?: number;           // frequency rank (smaller = more common)
}

export type Rating = 'again' | 'hard' | 'medium' | 'easy';

export interface UserWordProgress {
  wordId: string;
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  nextReviewDate: string; // YYYY-MM-DD (local)
  lastResult: Rating;
  timesReviewed: number;
  firstSeen: string;      // YYYY-MM-DD
  lastReviewed?: string;  // YYYY-MM-DD (optional, added in app v1)
  lapses?: number;        // how many times rated "again" after being learned
}
