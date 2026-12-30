// The contract of the store. The service worker is its only writer.
import type { Modelo } from '../core/model/settings';
import type { Stats } from '../core/review/leitner';
import type { Action, Shortcut, Shortcuts } from '../core/shortcuts';
import type { EstadoChange, SaveInput, TermInput } from '../core/store/reducers';
import type { Aparicion, Entrada, Stored } from '../core/store/types';
import type { ExportFile } from '../core/store/validate';

export type StoreRequest =
  | { type: 'store:get-for-path'; pathname: string }
  | { type: 'store:save'; input: SaveInput }
  | { type: 'store:edit'; entradaId: string; significado: string; nota: string }
  | { type: 'store:delete-entrada'; entradaId: string }
  | { type: 'store:delete-aparicion'; aparicionId: string }
  | { type: 'store:set-estados'; cambios: EstadoChange[] }
  | { type: 'store:set-visible'; visible: boolean }
  | { type: 'store:set-modelo-activo'; activo: boolean }
  | { type: 'store:set-modelo'; modelo: Modelo }
  | { type: 'store:get-settings' }
  | { type: 'store:set-atajo'; action: Action; atajo: Shortcut }
  | { type: 'store:reset-atajos' }
  | { type: 'store:save-term'; term: TermInput }
  | { type: 'store:delete-term'; termino: string }
  | { type: 'store:hide-term'; termino: string; oculto: boolean }
  | { type: 'store:export' }
  | { type: 'store:import'; data: unknown }
  | { type: 'vocab:list' }
  // `now` is the moment of the page that asks, as an ISO timestamp.
  | { type: 'review:get'; now: string }
  | { type: 'review:answer'; entradaId: string; sabia: boolean; now: string };

/** What one chapter needs. */
export interface PathView {
  apariciones: Aparicion[];
  entradas: Entrada[];
  marcasVisibles: boolean;
}

export type Vocabulary = Pick<Stored, 'entradas' | 'apariciones' | 'repaso' | 'capitulos'>;

export interface Responses {
  'vocab:list': Vocabulary;
  'review:get': { cola: string[]; stats: Stats };
  'review:answer': object;
  'store:get-for-path': PathView;
  'store:save': { entradaId: string; aparicionId: string };
  'store:edit': object;
  'store:delete-entrada': object;
  'store:delete-aparicion': object;
  'store:set-estados': object;
  'store:set-visible': object;
  'store:set-modelo-activo': object;
  'store:set-modelo': object;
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

/** Sent by the worker to the tabs; they ask again for what they need. */
export const STORE_CHANGED = 'lector:store-changed';

/** Opens the vocabulary page from a content script. */
export interface OpenVocabularyRequest {
  type: 'page:vocabulary';
}

export function isStoreRequest(message: unknown): message is StoreRequest {
  const type = (message as { type?: unknown } | null)?.type;
  return typeof type === 'string' && /^(store|vocab|review):/.test(type);
}

/** Sends a request to the worker and fails loudly when it could not be done. */
export async function send<R extends StoreRequest>(
  request: R,
): Promise<{ ok: true } & Responses[R['type']]> {
  const answer = (await chrome.runtime.sendMessage(request)) as Answer<R['type']> | undefined;
  if (!answer?.ok) throw new Error(answer?.error ?? 'No hubo respuesta de Lector.');
  return answer;
}
