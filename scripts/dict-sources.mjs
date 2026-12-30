// Shared by dict-fetch.mjs and dict-build.mjs.
// The addresses are fixed, but the publishers replace the files behind them:
// SOURCES.json records exactly which bytes were used.
export const SOURCES = [
  {
    file: 'wikdict-en-es.sqlite3',
    url: 'https://download.wikdict.com/dictionaries/sqlite/2/en-es.sqlite3',
  },
  {
    file: 'eswiktionary-raw.jsonl.gz',
    url: 'https://kaikki.org/eswiktionary/raw-wiktextract-data.jsonl.gz',
  },
];
