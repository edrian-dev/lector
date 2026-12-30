// The options page: export, import and reset, the user glossary, the
// shortcuts and the optional model. The words themselves are on the vocabulary page. Changes go through
// the service worker, like everywhere else.
import { VERSION } from '../core/store/migrate';
import { STORAGE_KEY, type Stored } from '../core/store/types';
import { toExport, validateImport, type ExportFile } from '../core/store/validate';
import { send } from '../shared/store-messages';
import { el } from '../ui/render';
import { startGlossary } from './glossary';
import { startModelSettings } from './model';
import { startShortcutSettings } from './shortcuts';

const MAX_FILE_BYTES = 10_000_000;

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const status = byId('status');
const visible = byId<HTMLInputElement>('visible');
const picker = byId<HTMLInputElement>('import');
const confirmBox = byId('confirm');
const confirmYes = byId<HTMLButtonElement>('confirm-yes');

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

async function read(): Promise<ExportFile> {
  return (await send({ type: 'store:export' })).data;
}

async function render(): Promise<void> {
  try {
    visible.checked = (await read()).ajustes.marcasVisibles;
  } catch (error) {
    say(`No se pudieron leer las palabras guardadas: ${error instanceof Error ? error.message : String(error)}`);
  }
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
    [el('p', {}, 'Se borrarán todas las palabras guardadas, su progreso de repaso y tu glosario. No se puede deshacer.')],
    'Borrar definitivamente',
    async () => {
      const { ajustes } = await read();
      const empty: Stored = {
        version: VERSION,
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
  if (area === 'local' && changes[STORAGE_KEY]) void render();
});

startGlossary({ read, attempt });
startShortcutSettings({ read, attempt });
startModelSettings({ read, attempt });
void render();
