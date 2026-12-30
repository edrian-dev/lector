// Candidate base forms of an English word. It deliberately over-generates:
// callers keep only the candidates that have a real entry.

const MAX_FORMS = 8;

// "base past participle"; alternatives are separated by "/".
const VERB_TABLE = `
arise arose arisen|awake awoke awoken|be was/were/am/is/are been/being|bear bore born/borne|
beat beat beaten|become became become|begin began begun|bend bent bent|bet bet bet|
bind bound bound|bite bit bitten|bleed bled bled|blow blew blown|break broke broken|
breed bred bred|bring brought brought|build built built|burn burnt burnt|buy bought bought|
cast cast cast|catch caught caught|choose chose chosen|cling clung clung|come came come|
cost cost cost|creep crept crept|cut cut cut|deal dealt dealt|dig dug dug|do did/does done|
draw drew drawn|dream dreamt dreamt|drink drank drunk|drive drove driven|dwell dwelt dwelt|
eat ate eaten|fall fell fallen|feed fed fed|feel felt felt|fight fought fought|
find found found|flee fled fled|fling flung flung|fly flew/flies flown|forbid forbade forbidden|
forecast forecast forecast|foresee foresaw foreseen|forget forgot forgotten|
forgive forgave forgiven|freeze froze frozen|get got gotten|give gave given|go went/goes gone|
grind ground ground|grow grew grown|hang hung hung|have had/has had|hear heard heard|
hide hid hidden|hit hit hit|hold held held|hurt hurt hurt|keep kept kept|kneel knelt knelt|
know knew known|lay laid laid|lead led led|lean leant leant|leap leapt leapt|
learn learnt learnt|leave left left|lend lent lent|let let let|lie lay lain|
light lit lit|lose lost lost|make made made|mean meant meant|meet met met|
mislead misled misled|mistake mistook mistaken|overcome overcame overcome|
oversee oversaw overseen|overtake overtook overtaken|pay paid paid|prove proved proven|
put put put|quit quit quit|read read read|rebuild rebuilt rebuilt|redo redid redone|
rewrite rewrote rewritten|ride rode ridden|ring rang rung|rise rose risen|run ran run|
saw sawed sawn|say said said|see saw seen|seek sought sought|sell sold sold|
send sent sent|set set set|sew sewed sewn|shake shook shaken|shed shed shed|
shine shone shone|shoot shot shot|show showed shown|shrink shrank shrunk|shut shut shut|
sing sang sung|sink sank sunk|sit sat sat|sleep slept slept|slide slid slid|
sling slung slung|speak spoke spoken|speed sped sped|spend spent spent|spill spilt spilt|
spin spun spun|split split split|spread spread spread|spring sprang sprung|
stand stood stood|steal stole stolen|stick stuck stuck|sting stung stung|
stride strode stridden|strike struck struck|string strung strung|strive strove striven|
swear swore sworn|sweep swept swept|swell swelled swollen|swim swam swum|swing swung swung|
take took taken|teach taught taught|tear tore torn|tell told told|think thought thought|
throw threw thrown|thrust thrust thrust|tread trod trodden|undergo underwent undergone|
understand understood understood|undertake undertook undertaken|undo undid undone|
uphold upheld upheld|upset upset upset|wake woke woken|wear wore worn|
weave wove woven|weep wept wept|win won won|wind wound wound|withdraw withdrew withdrawn|
withhold withheld withheld|withstand withstood withstood|write wrote written`;

const rows = VERB_TABLE.split('|').map((row) => row.trim().split(' '));

export const IRREGULAR_VERBS: readonly string[] = rows.map(([base]) => base!);

const PLURALS = `
children:child men:man women:woman people:person feet:foot teeth:tooth geese:goose mice:mouse
criteria:criterion phenomena:phenomenon analyses:analysis theses:thesis hypotheses:hypothesis
crises:crisis bases:basis axes:axis indices:index appendices:appendix matrices:matrix
vertices:vertex leaves:leaf lives:life knives:knife halves:half shelves:shelf selves:self
schemata:schema corpora:corpus formulae:formula dying:die lying:lie tying:tie`;

const irregular = new Map<string, string[]>();
function learn(form: string, base: string): void {
  if (form === base) return;
  const bases = irregular.get(form) ?? [];
  if (!bases.includes(base)) irregular.set(form, [...bases, base]);
}
for (const [base, ...forms] of rows) {
  for (const form of forms.join('/').split('/')) learn(form, base!);
}
for (const pair of PLURALS.trim().split(/\s+/)) {
  const [form, base] = pair.split(':');
  learn(form!, base!);
}

// Words that only look inflected.
const UNINFLECTED = new Set(
  `this bus series always species news its his as yes us gas thus plus perhaps sometimes
  besides towards whereas data during thing something nothing anything everything
  red bed need feed seed speed king ring sing bring spring string never other`.split(/\s+/),
);

const VOWEL = /[aeiou]/;
// A lone vowel before a final consonant: English would double the consonant
// unless the base ends in a silent e ("hop" gives "hopped", not "hoped").
const SHORT_SYLLABLE = /(^|[^aeiou])[aeiou][^aeiouwxy]$/;
const SILENT_E_ENDING = /([cgsuvz]|[^aeioulr]l)$/;

/** Candidates for what is left once -ed, -ing, -er or -est is removed. */
function stemForms(stem: string): string[] {
  if (stem.length < 2) return [];
  const last = stem.at(-1)!;
  if (last === stem.at(-2) && !VOWEL.test(last)) {
    const single = stem.slice(0, -1);
    // "fill" and "add" keep their double letter; "stop" and "run" do not.
    return 'lsfz'.includes(last) || single.length < 3 ? [stem, single] : [single, stem];
  }
  return SHORT_SYLLABLE.test(stem) || SILENT_E_ENDING.test(stem)
    ? [`${stem}e`, stem]
    : [stem, `${stem}e`];
}

function suffixForms(word: string): string[] {
  if (word.length < 3 || UNINFLECTED.has(word)) return [];
  const cut = (length: number) => word.slice(0, -length);

  if (word.endsWith('ies')) return [`${cut(3)}y`, cut(1)];
  if (word.endsWith('ied')) return [`${cut(3)}y`, cut(1)];
  if (/(sses|xes|ches|shes|zzes|oes)$/.test(word)) return [cut(2), cut(1)];
  if (word.endsWith('es')) return [cut(1), cut(2)];
  if (word.endsWith('s')) return word.endsWith('ss') ? [] : [cut(1)];
  if (word.endsWith('ed')) return stemForms(cut(2));
  if (word.endsWith('ing')) return stemForms(cut(3));
  if (word.endsWith('iest')) return [`${cut(4)}y`];
  if (word.endsWith('ier')) return [`${cut(3)}y`];
  if (word.endsWith('est')) return stemForms(cut(3));
  if (word.endsWith('er')) return stemForms(cut(2));
  return [];
}

/** Ordered base-form candidates; the first one is the lowercased word itself. */
export function baseForms(word: string): string[] {
  const lower = word.toLowerCase().replaceAll('\u2019', "'");
  const stripped = lower.replace(/'s?$/, '');
  const forms = [lower, stripped];
  forms.push(...(irregular.get(stripped) ?? []), ...suffixForms(stripped));
  return [...new Set(forms.filter((form) => form.length > 0))].slice(0, MAX_FORMS);
}
