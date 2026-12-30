// The only writer of the stored document. Requests run one at a time, so two
// tabs can never overwrite each other's changes.
import { migrate } from '../core/store/migrate';
import * as reducers from '../core/store/reducers';
import type { Stored } from '../core/store/types';
import { editErrors, isEstado, saveInputErrors, toExport, validateImport } from '../core/store/validate';
import type { Answer, StoreRequest } from '../shared/store-messages';

export interface Backend extends reducers.Ids {
  read(): Promise<unknown>;
  write(store: Stored): Promise<void>;
}

export interface StoreService {
  handle<R extends StoreRequest>(request: R): Promise<Answer<R['type']>>;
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
      if (!request.cambios.every(({ estado }) => isEstado(estado))) throw new Error('Estado desconocido.');
      return { store: reducers.setEstados(store, request.cambios) };
    case 'store:set-visible':
      return { store: reducers.setMarcasVisibles(store, request.visible === true) };
    case 'store:export':
      return { store, reply: { data: toExport(store, ids.now()) } };
    case 'store:import': {
      // Validated again here: this is the last stop before replacing it all.
      const result = validateImport(request.data);
      if (!result.ok) throw new Error(result.errores.join('\n'));
      return { store: reducers.replaceAll(store, result.data) };
    }
    default:
      throw new Error('Petición desconocida.');
  }
}

export function createStoreService(backend: Backend): StoreService {
  let queue: Promise<unknown> = Promise.resolve();

  async function run(request: StoreRequest): Promise<object> {
    // Throws on a newer version, before anything could be written over it.
    const current = migrate(await backend.read());
    const { store, reply } = apply(current, request, backend);
    if (store !== current) await backend.write(store);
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
