// The "Modelo (opcional)" section: the key, the model, the switch and the cache.
// The key is only ever sent to the worker; this page never reads it back.
import { CACHE_KEY } from '../core/model/cache';
import { isModelo } from '../core/model/settings';
import { STORAGE_KEY } from '../core/store/types';
import type { CacheAnswer, CacheRequest, SecretAnswer, SecretRequest } from '../shared/model-messages';
import { send } from '../shared/store-messages';
import type { Section } from './glossary';

async function ask<A extends SecretAnswer | CacheAnswer>(request: SecretRequest | CacheRequest) {
  const answer = (await chrome.runtime.sendMessage(request)) as A | undefined;
  if (!answer?.ok) throw new Error(answer?.error ?? 'No hubo respuesta de Lector.');
  return answer as Extract<A, { ok: true }>;
}

export function startModelSettings({ read }: Section): void {
  const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const form = byId<HTMLFormElement>('key-form');
  const input = byId<HTMLInputElement>('key');
  const keyStatus = byId('key-status');
  const message = byId('model-message');
  const model = byId<HTMLSelectElement>('model-name');
  const enabled = byId<HTMLInputElement>('model-on');
  const cacheCount = byId('cache-count');
  let present = false;

  /** Its own message line, next to the buttons that cause it. */
  async function run(action: () => Promise<unknown>, done: string, waiting = ''): Promise<void> {
    message.textContent = waiting;
    try {
      await action();
      message.textContent = done;
    } catch (error) {
      message.textContent = error instanceof Error ? error.message : String(error);
    }
  }

  async function drawSettings(): Promise<void> {
    const { activo, modelo } = (await read()).ajustes.modelo;
    model.value = modelo;
    // Without a key nothing is sent, so it does not show as on.
    enabled.checked = activo && present;
    enabled.disabled = !present;
  }

  async function drawKey(request: SecretRequest): Promise<void> {
    const { presente, ultimos4 } = await ask<SecretAnswer>(request);
    present = presente;
    keyStatus.textContent = !presente
      ? 'No hay ninguna clave guardada.'
      : ultimos4
        ? `Clave guardada, termina en ${ultimos4}.`
        : 'Clave guardada.';
    byId<HTMLButtonElement>('key-clear').disabled = !presente;
    byId<HTMLButtonElement>('key-test').disabled = !presente;
    await drawSettings();
  }

  async function drawCache(request: CacheRequest = { type: 'cache:status' }): Promise<void> {
    const { entradas } = await ask<CacheAnswer>(request);
    cacheCount.textContent = `Respuestas en la caché: ${entradas}.`;
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void run(async () => {
      await drawKey({ type: 'secret:set', clave: input.value });
      // Kept on screen only while it could not be saved, to be corrected.
      input.value = '';
    }, 'Clave guardada.');
  });
  byId('key-clear').addEventListener('click', () => {
    input.value = '';
    void run(() => drawKey({ type: 'secret:clear' }), 'Clave borrada. El modelo queda desactivado.');
  });
  byId('key-test').addEventListener('click', () => {
    void run(() => drawKey({ type: 'secret:test' }), 'La clave funciona.', 'Probando la clave…');
  });
  model.addEventListener('change', () => {
    const modelo = model.value;
    if (isModelo(modelo)) void run(() => send({ type: 'store:set-modelo', modelo }), 'Modelo guardado.');
  });
  enabled.addEventListener('change', () => {
    const activo = enabled.checked;
    void run(
      () => send({ type: 'store:set-modelo-activo', activo }),
      activo ? 'Modelo activado.' : 'Modelo desactivado.',
    );
  });
  byId('cache-clear').addEventListener('click', () => {
    void run(() => drawCache({ type: 'cache:clear' }), 'Caché vaciada.');
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes[CACHE_KEY]) void drawCache().catch(() => {});
    if (changes[STORAGE_KEY]) void drawSettings().catch(() => {});
  });
  void run(async () => {
    await drawKey({ type: 'secret:status' });
    await drawCache();
  }, '');
}
