// The contract of the store. The service worker is its only writer.
import type { Action, Shortcut, Shortcuts } from '../core/shortcuts';
import type { EstadoChange, SaveInput, TermInput } from '../core/store/reducers';
import type { Aparicion, Entrada } from '../core/store/types';
import type { ExportFile } from '../core/store/validate';

export type StoreRequest =
  | { type: 'store:get-for-path'; pathname: string }
  | { type: 'store:save'; input: SaveInput }
  | { type: 'store:edit'; entradaId: string; significado: string; nota: string }
  | { type: 'store:delete-entrada'; entradaId: string }
  | { type: 'store:delete-aparicion'; aparicionId: string }
  | { type: 'store:set-estados'; cambios: EstadoChange[] }
  | { type: 'store:set-visible'; visible: boolean }
  | { type: 'store:get-settings' }
  | { type: 'store:set-atajo'; action: Action; atajo: Shortcut }
  | { type: 'store:reset-atajos' }
  | { type: 'store:save-term'; term: TermInput }
  | { type: 'store:delete-term'; termino: string }
  | { type: 'store:hide-term'; termino: string; oculto: boolean }
  | { type: 'store:export' }
  | { type: 'store:import'; data: unknown };

/** What one chapter needs. */
export interface PathView {
  apariciones: Aparicion[];
  entradas: Entrada[];
  marcasVisibles: boolean;
}

export interface Responses {
  'store:get-for-path': PathView;
  'store:save': { entradaId: string; aparicionId: string };
  'store:edit': object;
  'store:delete-entrada': object;
  'store:delete-aparicion': object;
  'store:set-estados': object;
  'store:set-visible': object;
  'store:get-settings': { atajos: Shortcuts };
  'store:set-atajo': object;
  'store:reset-atajos': object;
  'store:save-term': object;
  'store:delete-term': object;
  'store:hide-term': object;
  'store:export': { data: ExportFile };
  'store:import': object;
}

export type Answer<T extends StoreRequest['type']> =
  | ({ ok: true } & Responses[T])
  | { ok: false; error: string };

export interface OpenOptionsRequest {
  type: 'options:open';
}

export function isStoreRequest(message: unknown): message is StoreRequest {
  const type = (message as { type?: unknown } | null)?.type;
  return typeof type === 'string' && type.startsWith('store:');
}

/** Sends a request to the worker and fails loudly when it could not be done. */
export async function send<R extends StoreRequest>(
  request: R,
): Promise<{ ok: true } & Responses[R['type']]> {
  const answer = (await chrome.runtime.sendMessage(request)) as Answer<R['type']> | undefined;
  if (!answer?.ok) throw new Error(answer?.error ?? 'No hubo respuesta de Lector.');
  return answer;
}
