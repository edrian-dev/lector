// The options page: the saved words by chapter, and export, import and reset.
// Changes go through the service worker, like everywhere else.
import { formatNote } from '../core/note';
import { LIMITS, STORAGE_KEY, type Aparicion, type Entrada, type Estado, type Stored } from '../core/store/types';
import { toExport, validateImport, type ExportFile } from '../core/store/validate';
import { send } from '../shared/store-messages';
import { copyNoteControl } from '../ui/copy';
import { el } from '../ui/render';
import { startGlossary } from './glossary';
import { startShortcutSettings } from './shortcuts';

const MAX_FILE_BYTES = 10_000_000;

const ESTADO_LABELS: Record<Estado, string> = {
  localizada: 'Localizada',
  'no-localizada': 'No localizada',
  ambigua: 'Ambigua',
  'sin-comprobar': 'Sin comprobar',
  'sin-ancla': 'En una imagen',
};

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const list = byId('list');
const status = byId('status');
const visible = byId<HTMLInputElement>('visible');
const picker = byId<HTMLInputElement>('import');
const confirmBox = byId('confirm');
const confirmYes = byId<HTMLButtonElement>('confirm-yes');

/** The appearance being edited; the list is not rebuilt under the user. */
let editing: string | null = null;
let accept: (() => Promise<void>) | null = null;

const say = (message: string) => (status.textContent = message);

async function attempt(action: () => Promise<unknown>, done = ''): Promise<void> {
  try {
    await action();
    say(done);
  } catch (error) {
    say(`No se pudo completar: ${error instanceof Error ? error.message : String(error)}`);
  }
}

function ask(title: string, body: Node[], yes: string | null, action: () => Promise<void>): void {
  byId('confirm-title').textContent = title;
  byId('confirm-body').replaceChildren(...body);
  confirmYes.hidden = yes === null;
  confirmYes.textContent = yes ?? '';
  accept = action;
  confirmBox.hidden = false;
  byId<HTMLButtonElement>('confirm-no').focus();
}

function dismiss(): void {
  confirmBox.hidden = true;
  accept = null;
  picker.value = '';
}

const button = (text: string, onClick: () => void, className = '') => {
  const element = el('button', { type: 'button', class: className }, text);
  element.addEventListener('click', onClick);
  return element;
};

function editForm(entrada: Entrada): HTMLElement {
  const meaning = el('textarea', { rows: '3', maxlength: String(LIMITS.significado) });
  const note = el('textarea', { rows: '2', maxlength: String(LIMITS.nota) });
  meaning.value = entrada.significado;
  note.value = entrada.nota;
  const done = () => {
    const id = editing;
    editing = null;
    // Back to the button that opened the form.
    void render().then(() => [...list.querySelectorAll('li')].find((row) => row.dataset['id'] === id)?.querySelector('button')?.focus());
  };
  const form = el(
    'form',
    {},
    el('label', {}, 'Significado', meaning),
    el('label', {}, 'Nota (opcional)', note),
    el('div', { class: 'row' }, el('button', { type: 'submit' }, 'Guardar cambios'), button('Cancelar', done)),
  );
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void attempt(async () => {
      await send({ type: 'store:edit', entradaId: entrada.id, significado: meaning.value, nota: note.value });
      done();
    }, 'Cambios guardados.');
  });
  return form;
}

function item(entrada: Entrada, aparicion: Aparicion, places: number): HTMLElement {
  const { id, estado, prefijo, exacto, sufijo } = aparicion;
  const element = el(
    'li',
    { 'data-estado': estado, 'data-id': id },
    el(
      'p',
      {},
      el('strong', { lang: 'en' }, entrada.termino),
      el('span', { class: 'badge' }, ESTADO_LABELS[estado]),
    ),
    aparicion.tipo === 'imagen'
      ? el('p', { class: 'context', lang: 'en' }, el('mark', {}, exacto))
      : el('p', { class: 'context', lang: 'en' }, `…${prefijo}`, el('mark', {}, exacto), `${sufijo}…`),
  );
  if (editing === id) {
    element.append(editForm(entrada));
    return element;
  }
  element.append(el('p', { class: 'meaning' }, entrada.significado));
  if (entrada.nota) element.append(el('p', { class: 'note' }, `Nota: ${entrada.nota}`));
  const actions = el(
    'div',
    { class: 'row' },
    button('Editar', () => {
      editing = id;
      void render().then(() => list.querySelector('textarea')?.focus());
    }),
    button('Borrar', () => {
      void attempt(() => send({ type: 'store:delete-aparicion', aparicionId: id }), 'Borrada.');
    }),
    copyNoteControl(() => formatNote(entrada, aparicion), ''),
  );
  if (places > 1) {
    actions.append(
      button(`Borrar en los ${places} lugares`, () => {
        void attempt(() => send({ type: 'store:delete-entrada', entradaId: entrada.id }), 'Borrada.');
      }),
    );
  }
  element.append(actions);
  return element;
}

async function read(): Promise<ExportFile> {
  return (await send({ type: 'store:export' })).data;
}

async function render(): Promise<void> {
  let data: ExportFile;
  try {
    data = await read();
  } catch (error) {
    list.replaceChildren();
    say(`No se pudieron leer las palabras guardadas: ${error instanceof Error ? error.message : String(error)}`);
    return;
  }
  visible.checked = data.ajustes.marcasVisibles;

  const chapters = new Map<string, Aparicion[]>();
  const places = new Map<string, number>();
  for (const aparicion of Object.values(data.apariciones)) {
    chapters.set(aparicion.pathname, [...(chapters.get(aparicion.pathname) ?? []), aparicion]);
    places.set(aparicion.entradaId, (places.get(aparicion.entradaId) ?? 0) + 1);
  }
  if (chapters.size === 0) {
    list.replaceChildren(el('p', { class: 'muted' }, 'Todavía no has guardado ninguna palabra.'));
    return;
  }
  list.replaceChildren(
    ...[...chapters]
      .sort(([a], [b]) => a.localeCompare(b))
      .flatMap(([pathname, apariciones]) => [
        el('h2', {}, pathname),
        el(
          'ul',
          { class: 'words' },
          ...apariciones
            .sort((a, b) => a.fecha.localeCompare(b.fecha))
            .flatMap((aparicion) => {
              const entrada = data.entradas[aparicion.entradaId];
              return entrada ? [item(entrada, aparicion, places.get(entrada.id)!)] : [];
            }),
        ),
      ]),
  );
}

visible.addEventListener('change', () => {
  void attempt(() => send({ type: 'store:set-visible', visible: visible.checked }));
});

byId('export').addEventListener('click', () => {
  void attempt(async () => {
    const data = await read();
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const link = el('a', { href: url, download: `lector-${data.exportado.slice(0, 10)}.json` });
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, 'Archivo exportado.');
});

async function readFile(file: File): Promise<unknown> {
  if (file.size > MAX_FILE_BYTES) throw new Error('El archivo es demasiado grande.');
  try {
    return JSON.parse(await file.text());
  } catch {
    throw new Error('El archivo no es JSON válido.');
  }
}

const count = (data: Stored) => {
  const terms = Object.keys(data.glosarioUsuario).length;
  const words = `${Object.keys(data.entradas).length} palabras en ${Object.keys(data.apariciones).length} lugares`;
  return terms > 0 ? `${words} y ${terms} términos de tu glosario` : words;
};

picker.addEventListener('change', () => {
  const file = picker.files?.[0];
  if (!file) return;
  say('');
  void (async () => {
    let json: unknown;
    let result: ReturnType<typeof validateImport>;
    try {
      json = await readFile(file);
      result = validateImport(json);
    } catch (error) {
      result = { ok: false, errores: [(error as Error).message] };
    }
    if (!result.ok) {
      const errors = el('ul', {}, ...result.errores.map((message) => el('li', {}, message)));
      ask('No se puede importar este archivo', [errors], null, async () => {});
      return;
    }
    const summary = el('p', {}, `El archivo contiene ${count(result.data)}.`);
    const warning = el('p', {}, 'Importar reemplaza todo lo guardado ahora.');
    ask('Importar palabras', [summary, warning], 'Reemplazar todo', async () => {
      await send({ type: 'store:import', data: json });
    });
  })();
});

byId('clear').addEventListener('click', () => {
  ask(
    'Borrar todo',
    [el('p', {}, 'Se borrarán todas las palabras guardadas y tu glosario. No se puede deshacer.')],
    'Borrar definitivamente',
    async () => {
      const { ajustes } = await read();
      const empty: Stored = {
        version: 3,
        entradas: {},
        apariciones: {},
        ajustes,
        glosarioUsuario: {},
        repaso: {},
        capitulos: {},
      };
      await send({ type: 'store:import', data: toExport(empty, new Date().toISOString()) });
    },
  );
});

byId('confirm-no').addEventListener('click', dismiss);
confirmYes.addEventListener('click', () => {
  const action = accept;
  dismiss();
  if (action) void attempt(action, 'Hecho.');
});

chrome.storage.onChanged.addListener((changes, area) => {
  const change = changes[STORAGE_KEY];
  if (area !== 'local' || !change) return;
  // Deleted elsewhere while being edited.
  const next = change.newValue as Stored | undefined;
  if (editing !== null && !next?.apariciones[editing]) editing = null;
  if (editing === null) void render();
});

startGlossary({ read, attempt });
startShortcutSettings({ read, attempt });
void render();
