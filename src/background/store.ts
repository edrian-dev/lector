// The only writer of the stored document. Requests run one at a time, so two
// tabs can never overwrite each other's changes.
import { glossaryKey } from '../core/glossary';
import { dueQueue, stats } from '../core/review/leitner';
import { isModelo } from '../core/model/settings';
import { ACTIONS, validateShortcut } from '../core/shortcuts';
import { migrate, VERSION } from '../core/store/migrate';
import * as reducers from '../core/store/reducers';
import { LIMITS, type Stored } from '../core/store/types';
import { editErrors, isEstado, saveInputErrors, termErrors, toExport, validateImport } from '../core/store/validate';
import type { Answer, StoreRequest } from '../shared/store-messages';

export interface Backend extends reducers.Ids {
  read(): Promise<unknown>;
  write(store: Stored): Promise<void>;
}

export interface StoreService {
  handle<R extends StoreRequest>(request: R): Promise<Answer<R['type']>>;
}

/**
 * The moment a review happens is the one of the page that shows the card, so
 * that what the user sees and what is scheduled agree on which day it is.
 */
function moment(value: unknown): Date {
  const now = new Date(typeof value === 'string' ? value : Number.NaN);
  if (Number.isNaN(now.getTime())) throw new Error('Fecha no válida.');
  return now;
}

function apply(
  store: Stored,
  request: StoreRequest,
  ids: reducers.Ids,
): { store: Stored; reply?: object } {
  switch (request.type) {
    case 'store:get-for-path': {
      // Oldest first: the storage itself keeps no useful order.
      const apariciones = Object.values(store.apariciones)
        .filter((item) => item.pathname === request.pathname)
        .sort((a, b) => a.fecha.localeCompare(b.fecha));
      const used = new Set(apariciones.map((item) => item.entradaId));
      const entradas = Object.values(store.entradas).filter((item) => used.has(item.id));
      return { store, reply: { apariciones, entradas, marcasVisibles: store.ajustes.marcasVisibles } };
    }
    case 'store:save': {
      const [problem] = saveInputErrors(request.input);
      if (problem) throw new Error(problem);
      const { store: next, entradaId, aparicionId } = reducers.save(store, request.input, ids);
      return { store: next, reply: { entradaId, aparicionId } };
    }
    case 'store:edit': {
      const { significado, nota } = request;
      const [problem] = editErrors(significado, nota);
      if (problem) throw new Error(problem);
      return { store: reducers.editEntrada(store, request.entradaId, { significado, nota }, ids.now()) };
    }
    case 'store:delete-entrada':
      return { store: reducers.deleteEntrada(store, request.entradaId) };
    case 'store:delete-aparicion':
      return { store: reducers.deleteAparicion(store, request.aparicionId) };
    case 'store:set-estados':
      // 'sin-ancla' is given when saving, never afterwards.
      if (!request.cambios.every(({ estado }) => isEstado(estado) && estado !== 'sin-ancla')) {
        throw new Error('Estado desconocido.');
      }
      return { store: reducers.setEstados(store, request.cambios) };
    case 'store:set-visible':
      return { store: reducers.setMarcasVisibles(store, request.visible === true) };
    case 'store:set-modelo-activo':
      return { store: reducers.setModeloActivo(store, request.activo === true) };
    case 'store:set-modelo':
      if (!isModelo(request.modelo)) throw new Error('Modelo desconocido.');
      return { store: reducers.setModelo(store, request.modelo) };
    case 'store:get-settings':
      return { store, reply: { atajos: store.ajustes.atajos } };
    case 'store:set-atajo': {
      const { action, atajo } = request;
      if (!ACTIONS.includes(action)) throw new Error('Acción desconocida.');
      const problem = validateShortcut(action, atajo, store.ajustes.atajos);
      if (problem) throw new Error(problem);
      return { store: reducers.setAtajo(store, action, atajo) };
    }
    case 'store:reset-atajos':
      return { store: reducers.resetAtajos(store) };
    case 'store:save-term': {
      const [problem] = termErrors(request.term);
      if (problem) throw new Error(problem);
      const key = glossaryKey(request.term.termino);
      const full = Object.keys(store.glosarioUsuario).length >= LIMITS.glosario;
      if (full && !Object.hasOwn(store.glosarioUsuario, key)) throw new Error('El glosario está lleno.');
      return { store: reducers.saveTerm(store, request.term, ids.now()) };
    }
    case 'store:delete-term':
      return { store: reducers.deleteTerm(store, String(request.termino)) };
    case 'store:hide-term': {
      const termino = String(request.termino);
      const key = glossaryKey(termino);
      if (!key || key === '__proto__' || termino.length > LIMITS.termino) throw new Error('Término no válido.');
      return { store: reducers.setTermHidden(store, termino, request.oculto === true, ids.now()) };
    }
    case 'store:export':
      return { store, reply: { data: toExport(store, ids.now()) } };
    case 'store:import': {
      // Validated again here: this is the last stop before replacing it all.
      const result = validateImport(request.data);
      if (!result.ok) throw new Error(result.errores.join('\n'));
      return { store: reducers.replaceAll(store, result.data) };
    }
    case 'vocab:list': {
      const { entradas, apariciones, repaso, capitulos } = store;
      return { store, reply: { entradas, apariciones, repaso, capitulos } };
    }
    case 'review:get': {
      const now = moment(request.now);
      return { store, reply: { cola: dueQueue(store, now), stats: stats(store, now) } };
    }
    case 'review:answer': {
      if (typeof request.sabia !== 'boolean') throw new Error('Respuesta no válida.');
      return { store: reducers.answerReview(store, String(request.entradaId), request.sabia, moment(request.now)) };
    }
    default:
      throw new Error('Petición desconocida.');
  }
}

export function createStoreService(backend: Backend): StoreService {
  let queue: Promise<unknown> = Promise.resolve();

  async function run(request: StoreRequest): Promise<object> {
    // Throws on a newer version, before anything could be written over it.
    const raw = await backend.read();
    const current = migrate(raw);
    const { store, reply } = apply(current, request, backend);
    // An older document is written back upgraded the first time it is read.
    const version = (raw as { version?: unknown } | null | undefined)?.version;
    const outdated = raw !== undefined && raw !== null && version !== VERSION;
    if (store !== current || outdated) await backend.write(store);
    return { ok: true, ...reply };
  }

  return {
    handle<R extends StoreRequest>(request: R) {
      const answer = queue.then(() => run(request)).catch((error: unknown) => ({
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      }));
      queue = answer;
      return answer as Promise<Answer<R['type']>>;
    },
  };
}
