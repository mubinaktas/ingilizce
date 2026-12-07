export type PartOfSpeech = 'noun' | 'verb' | 'adjective' | 'adverb' | 'phrasal verb' | 'preposition' | 'conjunction';

export interface Word {
  id: string;              // lowercase word, spaces -> '-', e.g. "figure-out"
  word: string;
  partOfSpeech: PartOfSpeech;
  definitionEn: string;    // simple B1-friendly English definition (own words)
  definitionTr: string;    // Turkish meaning(s), comma separated
  exampleSentence: string; // SHORT verbatim sentence from a real article (max ~30 words)
  sourceName: string;      // e.g. "BBC News", "The Guardian", "VOA Learning English"
  sourceUrl: string;       // exact article URL the sentence was copied from
  ipa: string;             // British IPA without slashes, e.g. "əˈtʃiːv"
  synonyms: string[];
  antonyms: string[];
  topic: string;           // e.g. "work", "environment", "technology", "health", "society", "education", "everyday"
  level: 'B1';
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
