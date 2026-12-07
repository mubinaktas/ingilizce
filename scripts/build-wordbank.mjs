#!/usr/bin/env node
/**
 * Kelime bankası derleyicisi — A1 → C2 seviye dosyalarını üretir:
 *   src/data/levels/{A1,A2,B1,B2,C1,C2}.json
 *
 * Yalnızca açık lisanslı kaynaklardan veri alır; hiçbir çeviri ya da cümle elle
 * yazılmaz. İndirilen dosyalar /tmp/wordbank-cache altında tutulur (repoya girmez).
 *
 *   node scripts/build-wordbank.mjs            # indir (önbellekte yoksa) + derle
 *   node scripts/build-wordbank.mjs --refresh  # önbelleği yok sayıp yeniden indir
 *
 * Kaynaklar (lisansları README'de ve uygulamanın Ayarlar > Kaynaklar bölümünde):
 *  1. Seviye listeleri — Open Language Profiles (github.com/openlanguageprofiles/olp-en-cefrj)
 *     - CEFR-J Wordlist 1.5 (A1–B2): Tono Laboratory, TUFS. Atıfla ticari/araştırma kullanımı serbest.
 *     - Octanove Vocabulary Profile C1/C2 1.0: Octanove Labs. CC BY-SA 4.0.
 *  2. Türkçe anlamlar, ABD IPA'sı, sıklık sırası, çekim → kök eşlemesi — Wiktionary (kaikki.org /
 *     wiktextract çıktısı), npm'de @langle/en-tr ve @langle/en paketleri olarak yeniden yayımlanmış
 *     hâli. CC BY-SA 4.0. (kaikki.org bu ortamdan erişilemediği için bu paketler kullanıldı;
 *     paketlerdeki "ai" kaynaklı anlamlar ATLANIR.)
 *  3. İngilizce tanımlar (yedek), eş/zıt anlamlılar, İngiliz IPA'sı — Open English WordNet
 *     (github.com/globalwordnet/english-wordnet, src/yaml). CC BY 4.0 + WordNet License.
 *  4. Örnek cümleler + Türkçe çevirileri — Tatoeba (CC BY 2.0 FR). Önce resmî
 *     downloads.tatoeba.org adresi denenir; erişilemezse aynı dışa aktarımın GitHub'daki
 *     birebir kopyası kullanılır.
 *  5. Elle seçilmiş ~217 B1 kelime (src/data/words-*.json) — makale cümleleriyle birlikte
 *     korunur ("featured"), çakışmada bunlar kazanır.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import yaml from 'js-yaml';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = '/tmp/wordbank-cache';
const OUT_DIR = path.join(ROOT, 'src/data/levels');
const REFRESH = process.argv.includes('--refresh');
const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

const OLP = 'https://raw.githubusercontent.com/openlanguageprofiles/olp-en-cefrj/master';
const OEWN = 'https://raw.githubusercontent.com/globalwordnet/english-wordnet/main/src/yaml';
const NPM = {
  'en-tr': '@langle/en-tr@2026.1206.1',
  en: '@langle/en@2026.1205.0',
  'en-defs': '@langle/en-defs@2026.1206.3',
};
const TATOEBA = {
  official: {
    eng: 'https://downloads.tatoeba.org/exports/per_language/eng/eng_sentences.tsv.bz2',
    tur: 'https://downloads.tatoeba.org/exports/per_language/tur/tur_sentences.tsv.bz2',
    links: 'https://downloads.tatoeba.org/exports/per_language/eng/eng-tur_links.tsv.bz2', // eng_id \t tur_id
  },
  // Tatoeba dışa aktarımının (15 Eylül 2026) değiştirilmemiş kopyası.
  mirror: {
    eng: 'https://raw.githubusercontent.com/QarDin/turkce-token-olcum/main/veri/eng_sentences.tsv.bz2',
    tur: 'https://raw.githubusercontent.com/QarDin/turkce-token-olcum/main/veri/tur_sentences.tsv.bz2',
    links: 'https://raw.githubusercontent.com/QarDin/turkce-token-olcum/main/veri/tur-eng_links.tsv.bz2', // tur_id \t eng_id
  },
};
const OEWN_FILES = [
  ...'abcdefghijklmnopqrstuvwxyz0'.split('').map((c) => `entries-${c}`),
  ...['Tops', 'act', 'animal', 'artifact', 'attribute', 'body', 'cognition', 'communication', 'event', 'feeling', 'food',
    'group', 'location', 'motive', 'object', 'person', 'phenomenon', 'plant', 'possession', 'process', 'quantity',
    'relation', 'shape', 'state', 'substance', 'time'].map((x) => `noun.${x}`),
  ...['body', 'change', 'cognition', 'communication', 'competition', 'consumption', 'contact', 'creation', 'emotion',
    'motion', 'perception', 'possession', 'social', 'stative', 'weather'].map((x) => `verb.${x}`),
  'adj.all', 'adj.pert', 'adj.ppl', 'adv.all',
];

/* ------------------------------------------------------------------ indirme */

function curl(url, dest) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const tmp = `${dest}.part`;
  const r = spawnSync('curl', ['-fsSL', '--retry', '3', '-m', '600', '-o', tmp, url], { stdio: ['ignore', 'ignore', 'pipe'] });
  if (r.status !== 0) {
    fs.rmSync(tmp, { force: true });
    return false;
  }
  fs.renameSync(tmp, dest);
  return true;
}

function fetchCached(url, name) {
  const dest = path.join(CACHE, name);
  if (!REFRESH && fs.existsSync(dest)) return dest;
  process.stdout.write(`  indiriliyor ${url}\n`);
  if (!curl(url, dest)) throw new Error(`İndirilemedi: ${url}`);
  return dest;
}

function fetchNpm(key, spec) {
  const dir = path.join(CACHE, 'npm', key);
  if (!REFRESH && fs.existsSync(path.join(dir, 'package/package.json'))) return path.join(dir, 'package');
  const [, name, version] = spec.match(/^(@?[^@]+)@(.+)$/);
  const meta = spawnSync('curl', ['-fsSL', `https://registry.npmjs.org/${name.replace('/', '%2F')}/${version}`], { encoding: 'utf8' });
  if (meta.status !== 0) throw new Error(`npm meta alınamadı: ${spec}`);
  const tarball = JSON.parse(meta.stdout).dist.tarball;
  const tgz = fetchCached(tarball, `npm/${key}.tgz`);
  fs.mkdirSync(dir, { recursive: true });
  const t = spawnSync('tar', ['xzf', tgz, '-C', dir]);
  if (t.status !== 0) throw new Error(`tar açılamadı: ${tgz}`);
  return path.join(dir, 'package');
}

function fetchTatoeba() {
  const out = {};
  let used = 'official';
  for (const k of ['eng', 'tur', 'links']) {
    const name = `tatoeba/${k}.tsv.bz2`;
    const dest = path.join(CACHE, name);
    const flag = path.join(CACHE, 'tatoeba/links-order');
    if (!REFRESH && fs.existsSync(dest)) {
      out[k] = dest;
      if (k === 'links' && fs.existsSync(flag)) used = fs.readFileSync(flag, 'utf8').trim();
      continue;
    }
    process.stdout.write(`  indiriliyor Tatoeba ${k}\n`);
    if (curl(TATOEBA.official[k], dest)) {
      if (k === 'links') { used = 'official'; fs.writeFileSync(flag, used); }
    } else if (curl(TATOEBA.mirror[k], dest)) {
      process.stdout.write(`    (resmî adres erişilemedi, GitHub kopyası kullanıldı)\n`);
      if (k === 'links') { used = 'mirror'; fs.writeFileSync(flag, used); }
    } else throw new Error(`Tatoeba indirilemedi: ${k}`);
    out[k] = dest;
  }
  out.linksEngFirst = used === 'official';
  return out;
}

async function* bzLines(file) {
  const p = spawnSync('bzip2', ['--help']);
  if (p.error) throw new Error('bzip2 gerekli');
  const { spawn } = await import('node:child_process');
  const child = spawn('bzcat', [file], { stdio: ['ignore', 'pipe', 'inherit'] });
  const rl = readline.createInterface({ input: child.stdout, crlfDelay: Infinity });
  for await (const line of rl) yield line;
}

/* ------------------------------------------------------------------ yardımcılar */

function parseCsv(text) {
  const rows = [];
  let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') { cur += '"'; i++; } else q = false;
      } else cur += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cur); rows.push(row); row = []; cur = '';
    } else cur += c;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}

const toId = (w) => w.trim().toLowerCase().replace(/\s+/g, '-');
const uniq = (a) => [...new Set(a)];

/** CEFR listesi türü → (görünen tür, wiktionary türleri, wordnet türleri) */
const POS = {
  noun: ['noun', ['noun', 'proper noun'], ['n']],
  verb: ['verb', ['verb'], ['v']],
  vern: ['verb', ['verb'], ['v']],
  'be-verb': ['verb', ['verb'], ['v']],
  'do-verb': ['verb', ['verb'], ['v']],
  'have-verb': ['verb', ['verb'], ['v']],
  'modal auxiliary': ['modal verb', ['verb', 'auxiliary'], ['v']],
  adjective: ['adjective', ['adjective'], ['a', 's']],
  adverb: ['adverb', ['adverb'], ['r']],
  pronoun: ['pronoun', ['pronoun'], []],
  preposition: ['preposition', ['preposition', 'prepositional phrase'], []],
  determiner: ['determiner', ['determiner', 'article'], []],
  conjunction: ['conjunction', ['conjunction'], []],
  number: ['number', ['numeral'], ['a', 'n']],
  interjection: ['interjection', ['interjection'], []],
  'infinitive-to': ['particle', ['particle'], []],
};
const posInfo = (p) => POS[p?.trim()] ?? ['noun', ['noun'], ['n']];

/* ------------------------------------------------------------------ 1. seviye listeleri */

function loadLevelLists() {
  const cefrj = parseCsv(fs.readFileSync(fetchCached(`${OLP}/cefrj-vocabulary-profile-1.5.csv`, 'olp/cefrj-1.5.csv'), 'utf8'));
  const octa = parseCsv(fs.readFileSync(fetchCached(`${OLP}/octanove-vocabulary-profile-c1c2-1.0.csv`, 'olp/octanove-c1c2-1.0.csv'), 'utf8'));
  const rows = [];
  for (const r of cefrj.slice(1)) rows.push({ head: r[0], pos: r[1], level: r[2]?.trim(), src: 'cefrj' });
  for (const r of octa.slice(1)) rows.push({ head: r[0], pos: r[1], level: r[2]?.trim(), src: 'octanove' });

  /** id → giriş; aynı kelimenin farklı türleri tek girişte toplanır, en düşük seviye alınır. */
  const byId = new Map();
  const variantToId = new Map();
  rows.forEach((r, order) => {
    if (!r.head?.trim() || !LEVELS.includes(r.level)) return;
    const variants = uniq(r.head.split('/').map((s) => s.trim()).filter(Boolean));
    // "a.m./A.M./am/AM" gibi: büyük-küçük harf farkı olan tekrarları ele
    const seen = new Set();
    const vs = variants.filter((v) => (seen.has(v.toLowerCase()) ? false : (seen.add(v.toLowerCase()), true)));
    const existing = vs.map((v) => variantToId.get(v.toLowerCase())).find(Boolean);
    const id = existing ?? toId(vs[0]);
    let e = byId.get(id);
    if (!e) {
      e = { id, word: vs[0], variants: [], level: r.level, pos: [], order, src: r.src };
      byId.set(id, e);
    }
    if (LEVELS.indexOf(r.level) < LEVELS.indexOf(e.level)) e.level = r.level;
    for (const v of vs) {
      if (v !== e.word && !e.variants.includes(v)) e.variants.push(v);
      if (!variantToId.has(v.toLowerCase())) variantToId.set(v.toLowerCase(), id);
    }
    const p = r.pos?.trim();
    if (p && !e.pos.includes(p)) e.pos.push(p);
  });
  return { byId, variantToId, rowCount: rows.length };
}

/* ------------------------------------------------------------------ 2. Wiktionary (langle) */

function loadWiktionary() {
  const trDir = fetchNpm('en-tr', NPM['en-tr']);
  const enDir = fetchNpm('en', NPM.en);
  const defsDir = fetchNpm('en-defs', NPM['en-defs']);
  const idx = JSON.parse(fs.readFileSync(path.join(trDir, 'index.json'), 'utf8'));
  const sources = idx.sources;
  const tr = {};
  for (const s of idx.shards) Object.assign(tr, JSON.parse(fs.readFileSync(path.join(trDir, s.file), 'utf8')));
  const defsIdx = JSON.parse(fs.readFileSync(path.join(defsDir, 'index.json'), 'utf8'));
  const defs = {};
  for (const s of defsIdx.shards) Object.assign(defs, JSON.parse(fs.readFileSync(path.join(defsDir, s.file), 'utf8')));
  const ipa = JSON.parse(fs.readFileSync(path.join(enDir, 'ipa.json'), 'utf8'));
  const freq = JSON.parse(fs.readFileSync(path.join(enDir, 'freq.json'), 'utf8'));
  const lemmas = JSON.parse(fs.readFileSync(path.join(enDir, 'lemmas.json'), 'utf8'));
  const rank = new Map();
  freq.forEach((w, i) => { if (!rank.has(w)) rank.set(w, i + 1); });
  const forms = new Map(); // lemma → çekimli biçimler
  for (const [f, l] of Object.entries(lemmas)) {
    for (const lem of String(l).split('|')) {
      const a = forms.get(lem) ?? [];
      a.push(f);
      forms.set(lem, a);
    }
  }
  return { tr, sources, defs, ipa, rank, forms };
}

function cleanTr(s) {
  return s.replace(/\s+/g, ' ').trim().replace(/[;:,]+$/, '').trim();
}

/** Türkçe anlamlar: türü uyan anlamlardan, AI kaynaklıları atlayarak, en fazla 5 kısa karşılık. */
function turkishFor(entry, wk) {
  const cands = [];
  const keys = [entry.word, ...entry.variants];
  for (const k of keys) {
    const hit = wk.tr[k] ?? wk.tr[k.toLowerCase()];
    if (!hit) continue;
    const srcName = wk.sources[hit[1]];
    if (srcName === 'ai') continue;
    cands.push({ senses: hit[0], src: srcName });
    break;
  }
  if (!cands.length) return null;
  const { senses, src } = cands[0];
  const wantPos = new Set(entry.pos.flatMap((p) => posInfo(p)[1]));
  let pick = senses.filter((s) => wantPos.has(s[0]));
  if (!pick.length) pick = senses;
  const items = [];
  const glosses = [];
  for (const s of pick.slice(0, 4)) {
    const txt = cleanTr(s[1] ?? '');
    if (!txt) continue;
    const parts = txt.split(/,\s*/);
    const short = parts.every((p) => p.length <= 40) ? parts : [txt];
    for (const p of short) {
      const v = cleanTr(p);
      if (v && !items.some((x) => x.toLocaleLowerCase('tr') === v.toLocaleLowerCase('tr'))) items.push(v);
    }
    if (s[2] && !/^translations?$/i.test(s[2])) glosses.push({ pos: s[0], en: s[2] });
  }
  // Çok uzun (tanım niteliğindeki) maddeleri kısalt; kısa karşılık varsa onları öne al
  let out = items.filter((x) => x.length <= 40);
  if (!out.length && items.length) {
    const first = items[0].split(/(?<=[.;])\s/)[0];
    out = [first.length > 110 ? `${first.slice(0, 107).trimEnd()}…` : first];
  }
  return { tr: out.slice(0, 5).join(', '), glosses, src };
}

/* ------------------------------------------------------------------ 3. Open English WordNet */

function loadWordnet() {
  const entries = new Map(); // lemma → { pos: { senses:[{synset, antonym}], pron } }
  const synsets = new Map(); // id → { def, members }
  for (const f of OEWN_FILES) {
    const file = fetchCached(`${OEWN}/${f}.yaml`, `oewn/${f}.yaml`);
    const data = yaml.load(fs.readFileSync(file, 'utf8'));
    if (f.startsWith('entries-')) {
      for (const [lemma, byPos] of Object.entries(data)) entries.set(lemma, byPos);
    } else {
      for (const [id, s] of Object.entries(data)) synsets.set(id, { def: s.definition ?? [], members: s.members ?? [] });
    }
  }
  return { entries, synsets };
}

function wordnetFor(entry, wn, rank) {
  const lemma = [entry.word, ...entry.variants].find((v) => wn.entries.has(v) || wn.entries.has(v.toLowerCase()));
  if (!lemma) return null;
  const byPos = wn.entries.get(lemma) ?? wn.entries.get(lemma.toLowerCase());
  const wantPos = uniq(entry.pos.flatMap((p) => posInfo(p)[2]));
  const posOrder = uniq([...wantPos, ...Object.keys(byPos)]).filter((p) => byPos[p]);
  if (!wantPos.some((p) => byPos[p])) return { ipa: pronOf(byPos), defs: [], syn: [], ant: [] };
  const defs = [], syn = [], ant = [];
  for (const p of posOrder) {
    if (!wantPos.includes(p)) continue;
    const senses = byPos[p].sense ?? [];
    senses.forEach((s, i) => {
      const ss = wn.synsets.get(s.synset);
      if (!ss) return;
      if (defs.length < 2 && ss.def[0] && (i === 0 || defs.length === 0 || defs[0].pos !== p)) defs.push({ pos: p, en: ss.def[0] });
      // Eş anlamlılar: yalnızca ilk iki anlamdan ve yaygın (sıklık listesinde ilk 20 000) kelimelerden
      if (i < 2 && p === wantPos.find((x) => byPos[x])) {
        for (const m of ss.members) {
          const ml = m.toLowerCase();
          if (ml === lemma.toLowerCase() || m.includes('_') || /\s/.test(m) || syn.includes(m)) continue;
          if ((rank.get(ml) ?? Infinity) <= 20000) syn.push(m);
        }
      }
      for (const a of s.antonym ?? []) {
        const w = String(a).split('%')[0].replace(/_/g, ' ');
        if (!ant.includes(w)) ant.push(w);
      }
    });
  }
  return { ipa: pronOf(byPos), defs, syn: syn.slice(0, 3), ant: ant.slice(0, 2) };
}

function pronOf(byPos) {
  let us = '';
  for (const p of Object.values(byPos)) {
    for (const pr of p.pronunciation ?? []) {
      if (!pr.variety || pr.variety === 'GB') return cleanIpa(pr.value);
      if (!us) us = pr.value;
    }
  }
  return us ? cleanIpa(us) : '';
}
const cleanIpa = (s) => String(s ?? '').replace(/^[/[]|[/\]]$/g, '').replace(/\./g, '').replace(/'/g, 'ˈ').replace(/,/g, 'ˌ').trim();

/* ------------------------------------------------------------------ 4. Tatoeba */

const TOKEN_RE = /[a-z]+(?:['’][a-z]+)*/g;
const tokenize = (s) => s.toLowerCase().match(TOKEN_RE) ?? [];

async function loadTatoeba(neededForms) {
  const t = fetchTatoeba();
  const engToTur = new Map();
  for await (const line of bzLines(t.links)) {
    const [a, b] = line.split('\t');
    const [e, tr] = t.linksEngFirst ? [a, b] : [b, a];
    const list = engToTur.get(e);
    if (list) list.push(tr); else engToTur.set(e, [tr]);
  }
  const tur = new Map();
  for await (const line of bzLines(t.tur)) {
    const i = line.indexOf('\t');
    const id = line.slice(0, i);
    const text = line.slice(line.indexOf('\t', i + 1) + 1);
    tur.set(id, text);
  }
  const sents = []; // { id, text, toks, tr }
  const index = new Map(); // biçim → sentence index listesi
  for await (const line of bzLines(t.eng)) {
    const i = line.indexOf('\t');
    const id = line.slice(0, i);
    const trIds = engToTur.get(id);
    if (!trIds) continue;
    const text = line.slice(line.indexOf('\t', i + 1) + 1).trim();
    const toks = tokenize(text);
    if (toks.length < 3 || toks.length > 15) continue;
    if (/[0-9]|["“”«»]|\.\.\.|…/.test(text) || !/[.?!]$/.test(text)) continue;
    const trTexts = trIds
      .sort((x, y) => Number(x) - Number(y))
      .map((x) => tur.get(x))
      .filter((x) => x && x.length <= 160);
    if (!trTexts.length) continue;
    const k = sents.length;
    sents.push({ id: Number(id), text, n: toks.length, toks, tr: trTexts[0], trCount: trTexts.length });
    for (const tok of new Set(toks)) {
      if (!neededForms.has(tok)) continue;
      const a = index.get(tok);
      if (a) a.push(k); else index.set(tok, [k]);
    }
  }
  return { sents, index };
}

function findExample(entry, forms, tb, used) {
  let best = null;
  let bestScore = Infinity;
  const heads = [entry.word, ...entry.variants].map((v) => tokenize(v)).filter((t) => t.length);
  for (const toks of heads) {
    const exactFirst = toks[0];
    const firstForms = new Set([exactFirst, ...(toks.length === 1 ? forms.get(exactFirst) ?? [] : forms.get(exactFirst) ?? [])]);
    const anchor = toks.length === 1 ? null : toks[toks.length - 1];
    const candIdx = new Set();
    if (anchor) for (const k of tb.index.get(anchor) ?? []) candIdx.add(k);
    else for (const f of firstForms) for (const k of tb.index.get(f) ?? []) candIdx.add(k);
    for (const k of candIdx) {
      const s = tb.sents[k];
      let exact = false, found = false;
      for (let i = 0; i <= s.toks.length - toks.length; i++) {
        if (!firstForms.has(s.toks[i])) continue;
        let ok = true;
        for (let j = 1; j < toks.length; j++) if (s.toks[i + j] !== toks[j]) { ok = false; break; }
        if (ok) { found = true; if (s.toks[i] === exactFirst) { exact = true; break; } }
      }
      if (!found) continue;
      const score = (exact ? 0 : 6) + (used.has(s.id) ? 25 : 0) + Math.abs(s.n - 8) + (s.n < 5 ? 3 : 0) - Math.min(2, s.trCount - 1) * 0.5 + s.id / 1e9;
      if (score < bestScore) { bestScore = score; best = s; }
    }
  }
  return best;
}

/* ------------------------------------------------------------------ 5. elle seçilmiş kelimeler */

function loadCurated() {
  const dir = path.join(ROOT, 'src/data');
  const out = [];
  for (const f of fs.readdirSync(dir).filter((x) => /^words-.*\.json$/.test(x)).sort()) {
    const arr = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    for (const w of Array.isArray(arr) ? arr : arr.words ?? []) out.push(w);
  }
  return out;
}

/* ------------------------------------------------------------------ derleme */

async function main() {
  console.log('1/5 Seviye listeleri');
  const { byId, variantToId, rowCount } = loadLevelLists();
  console.log(`   ${rowCount} satır → ${byId.size} başlık`);

  console.log('2/5 Wiktionary verileri (@langle/en-tr, @langle/en, @langle/en-defs)');
  const wk = loadWiktionary();

  console.log('3/5 Open English WordNet');
  const wn = loadWordnet();

  // Elle seçilmiş kelimeleri eşle (id ya da yazım varyantıyla)
  const curated = loadCurated();
  const curatedById = new Map();
  let curatedUnlisted = 0;
  for (const c of curated) {
    const id = c.id || toId(c.word);
    const target = byId.get(id) ? id : variantToId.get(c.word.toLowerCase());
    if (target && byId.has(target)) {
      const e = byId.get(target);
      if (target !== id) {
        // Kullanıcı ilerlemesi eski id'ye bağlı: girişi küratörlü id ile yeniden anahtarla
        byId.delete(target);
        if (e.word.toLowerCase() !== c.word.toLowerCase()) e.variants = uniq([e.word, ...e.variants.filter((v) => v.toLowerCase() !== c.word.toLowerCase())]);
        e.id = id;
        e.word = c.word;
        byId.set(id, e);
      }
      curatedById.set(id, c);
    } else {
      curatedUnlisted++;
      byId.set(id, { id, word: c.word, variants: [], level: 'B1', pos: [c.partOfSpeech], order: 1e6, src: 'curated' });
      curatedById.set(id, c);
    }
  }
  console.log(`   ${curated.length} küratörlü kelime (${curatedUnlisted} tanesi listede yok → B1)`);

  // Gerekli biçimler (Tatoeba dizini için)
  const neededForms = new Set();
  for (const e of byId.values()) {
    for (const v of [e.word, ...e.variants]) {
      const toks = tokenize(v);
      if (!toks.length) continue;
      neededForms.add(toks[toks.length - 1]);
      neededForms.add(toks[0]);
      for (const f of wk.forms.get(toks[0]) ?? []) neededForms.add(f);
    }
  }

  console.log('4/5 Tatoeba İngilizce–Türkçe cümle çiftleri');
  const tb = await loadTatoeba(neededForms);
  console.log(`   ${tb.sents.length} uygun cümle çifti`);

  console.log('5/5 Birleştirme');
  const rankOf = (e) => {
    const toks = tokenize(e.word);
    if (toks.length === 1) return wk.rank.get(toks[0]) ?? wk.rank.get(e.word.toLowerCase()) ?? 90000 + e.order;
    return wk.rank.get(e.word.toLowerCase()) ?? 60000 + Math.max(...toks.map((t) => wk.rank.get(t) ?? 30000));
  };

  // Sık kelimeler önce örnek cümle seçsin (aynı cümlenin tekrarını azaltır)
  const all = [...byId.values()].map((e) => ({ e, r: rankOf(e) }));
  all.sort((a, b) => LEVELS.indexOf(a.e.level) - LEVELS.indexOf(b.e.level) || a.r - b.r);

  const used = new Set();
  const stats = Object.fromEntries(LEVELS.map((l) => [l, { total: 0, tr: 0, en: 0, ipa: 0, ex: 0, exTatoeba: 0, featured: 0, syn: 0 }]));
  const perLevel = Object.fromEntries(LEVELS.map((l) => [l, []]));

  for (const { e, r } of all) {
    const c = curatedById.get(e.id);
    const t = turkishFor(e, wk);
    const w = wordnetFor(e, wn, wk.rank);
    const primary = posInfo(e.pos[0]);
    const posList = uniq(e.pos.map((p) => posInfo(p)[0]));
    const out = { w: e.word };
    if (e.id !== toId(e.word)) out.i = e.id;
    out.p = c?.partOfSpeech ?? primary[0];
    if (posList.length > 1 || (c && !posList.includes(out.p))) out.ps = uniq([out.p, ...posList]);
    if (e.variants.length) out.v = e.variants;

    // İngilizce tanımlar: Wiktionary (çeviri tablosu açıklaması / en-defs), yoksa WordNet; en fazla 2
    const ens = [];
    const pushEn = (s) => {
      const v = String(s ?? '').replace(/\s+/g, ' ').trim();
      if (!v || v.length > (ens.length ? 160 : 220)) return;
      const key = (x) => x.toLowerCase().replace(/[^a-z ]/g, '').slice(0, 24);
      if (!ens.some((x) => key(x) === key(v))) ens.push(v);
    };
    if (c) pushEn(c.definitionEn);
    for (const g of t?.glosses ?? []) if (ens.length < 1) pushEn(g.en);
    if (!ens.length) {
      const d = wk.defs[e.word.toLowerCase()];
      const want = new Set(e.pos.flatMap((p) => posInfo(p)[1]));
      for (const [p, def] of d ?? []) if (ens.length < 1 && (want.has(p) || !d.some(([q]) => want.has(q)))) pushEn(def);
    }
    for (const d of w?.defs ?? []) if (ens.length < 2) pushEn(d.en);
    for (const g of t?.glosses ?? []) if (ens.length < 2) pushEn(g.en);
    out.tr = c?.definitionTr || t?.tr || '';
    out.en = ens[0] ?? '';
    if (ens[1] && !c) out.en2 = ens[1];
    const ipa = c?.ipa || w?.ipa || cleanIpa(wk.ipa[e.word.toLowerCase()]);
    if (ipa) out.ipa = ipa;
    const syn = c?.synonyms?.length ? c.synonyms : w?.syn ?? [];
    const ant = c?.antonyms?.length ? c.antonyms : w?.ant ?? [];
    if (syn.length) out.syn = syn.slice(0, 3);
    if (ant.length) out.ant = ant.slice(0, 2);
    out.r = r;

    if (c) {
      out.f = 1;
      out.t = c.topic;
      out.ex = c.exampleSentence;
      out.sn = c.sourceName;
      out.su = c.sourceUrl;
    } else {
      const s = findExample(e, wk.forms, tb, used);
      if (s) {
        used.add(s.id);
        out.ex = s.text;
        out.et = s.tr;
        out.ei = s.id;
      }
    }
    perLevel[e.level].push(out);
    const st = stats[e.level];
    st.total++;
    if (out.tr) st.tr++;
    if (out.en) st.en++;
    if (out.ipa) st.ipa++;
    if (out.ex) st.ex++;
    if (out.ei) st.exTatoeba++;
    if (out.f) st.featured++;
    if (out.syn) st.syn++;
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  for (const l of LEVELS) {
    const list = perLevel[l].sort((a, b) => (b.f ?? 0) - (a.f ?? 0) || a.r - b.r);
    const body = `[\n${list.map((x) => JSON.stringify(x)).join(',\n')}\n]\n`;
    fs.writeFileSync(path.join(OUT_DIR, `${l}.json`), body);
    stats[l].kb = Math.round(Buffer.byteLength(body) / 1024);
  }
  fs.writeFileSync(path.join(OUT_DIR, 'stats.json'), `${JSON.stringify({ builtAt: new Date().toISOString().slice(0, 10), levels: stats }, null, 1)}\n`);
  console.table(stats);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
