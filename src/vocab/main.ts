// The vocabulary page: list, review and figures. It reads through the service
// worker, which is also the only one that writes.
import { boxCounts, CAJAS, INTERVALS } from '../core/review/leitner';
import { bookOptions, buildRows, chapterOptions, type Option, type Row } from '../core/review/vocab';
import { STORAGE_KEY } from '../core/store/types';
import { send, type Vocabulary } from '../shared/store-messages';
import { el } from '../ui/render';
import { watchDay } from './day';
import { startList } from './list';
import { startReview } from './review';
import { byId, type View } from './shared';

type ViewName = 'list' | 'review' | 'stats';

const status = byId('status');
const book = byId<HTMLSelectElement>('book');
const chapter = byId<HTMLSelectElement>('chapter');
const nav = [...document.querySelectorAll<HTMLButtonElement>('nav button')];

let data: Vocabulary = { entradas: {}, apariciones: {}, repaso: {}, capitulos: {} };
let rows: Row[] = [];
let view: ViewName = 'list';
let loads = 0;

const say = (message: string) => (status.textContent = message);

const shared: View = {
  rows: () => rows,
  scope: () => ({ libroId: book.value, pathname: chapter.value }),
  async attempt(action, done = '') {
    try {
      await action();
      say(done);
    } catch (error) {
      say(`No se pudo completar: ${error instanceof Error ? error.message : String(error)}`);
    }
  },
};

const list = startList(shared);
const review = startReview(shared);

/** Keeps the choice while it still exists. */
function fill(select: HTMLSelectElement, all: string, options: Option[]): void {
  const chosen = select.value;
  select.replaceChildren(
    el('option', { value: '' }, all),
    ...options.map(({ value, label }) => el('option', { value }, label)),
  );
  select.value = options.some((option) => option.value === chosen) ? chosen : '';
}

function fillScope(): void {
  fill(book, 'Todos los libros', bookOptions(rows));
  fill(chapter, 'Todos los capítulos', chapterOptions(rows, book.value));
  chapter.disabled = !book.value;
}

async function figures(): Promise<void> {
  const { stats } = await send({ type: 'review:get', now: new Date().toISOString() });
  byId('figures').replaceChildren(
    ...(
      [
        ['Guardadas', stats.guardadas],
        ['Pendientes hoy', stats.pendientesHoy],
        ['Aprendidas', stats.aprendidas],
      ] as const
    ).flatMap(([label, value]) => [el('dt', {}, label), el('dd', {}, String(value))]),
  );
  const counts = boxCounts(data);
  document.querySelector('#boxes tbody')!.replaceChildren(
    ...CAJAS.map((caja) =>
      el(
        'tr',
        {},
        el('th', { scope: 'row' }, String(caja)),
        el('td', {}, INTERVALS[caja] === 1 ? '1 día' : `${INTERVALS[caja]} días`),
        el('td', {}, String(counts[caja])),
      ),
    ),
  );
}

async function load(): Promise<boolean> {
  const ticket = (loads += 1);
  try {
    const next = await send({ type: 'vocab:list' });
    if (ticket !== loads) return false;
    data = next;
  } catch (error) {
    say(`No se pudieron leer las palabras guardadas: ${error instanceof Error ? error.message : String(error)}`);
    return false;
  }
  rows = buildRows(data);
  fillScope();
  return true;
}

function show(name: ViewName): void {
  view = name;
  for (const item of nav) {
    if (item.dataset['view'] === name) item.setAttribute('aria-current', 'page');
    else item.removeAttribute('aria-current');
  }
  for (const other of ['list', 'review', 'stats']) byId(`view-${other}`).hidden = other !== name;
  byId('scope').hidden = name === 'stats';
  say('');
  if (name === 'review') void review.start(true);
  else review.stop();
  if (name === 'list') list.reset();
  if (name === 'stats') void shared.attempt(figures);
}

/** `fresh` starts over, as after a new day; otherwise what is open is kept. */
async function refresh(fresh = false): Promise<void> {
  if (!(await load())) return;
  if (view === 'list') list.render();
  else if (view === 'stats') await shared.attempt(figures);
  else if (fresh) await review.start();
  else review.sync();
}

for (const item of nav) item.addEventListener('click', () => show(item.dataset['view'] as ViewName));

for (const select of [book, chapter]) {
  select.addEventListener('change', () => {
    if (select === book) chapter.value = '';
    fillScope();
    if (view === 'review') void review.start();
    else list.reset();
  });
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes[STORAGE_KEY]) void refresh();
});
watchDay(() => void refresh(true));

void load().then(() => show('list'));
