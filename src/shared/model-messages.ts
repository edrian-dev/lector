// The contract of the optional model: suggestions for the content script, and
// the key and the cache for the options page. The key travels one way only.
import type { Query } from '../core/resolve';

export interface SenseRequest extends Query {
  type: 'sense:suggest';
  /** Tells apart the `sense:pending` notice of this request. */
  id: string;
}

/** Sent to the tab only when there is a call to wait for. */
export interface SensePendingMessage {
  type: 'sense:pending';
  id: string;
}

export type SecretRequest =
  | { type: 'secret:set'; clave: string }
  | { type: 'secret:clear' }
  | { type: 'secret:status' }
  | { type: 'secret:test' };

export type SecretAnswer = { ok: true; presente: boolean; ultimos4: string } | { ok: false; error: string };

export type CacheRequest = { type: 'cache:status' } | { type: 'cache:clear' };

export type CacheAnswer = { ok: true; entradas: number } | { ok: false; error: string };

const typeOf = (message: unknown): unknown => (message as { type?: unknown } | null)?.type;

export function isSenseRequest(message: unknown): message is SenseRequest {
  const request = message as Partial<SenseRequest> | null;
  return (
    request?.type === 'sense:suggest' &&
    typeof request.id === 'string' &&
    typeof request.palabra === 'string' &&
    typeof request.oracion === 'string' &&
    typeof request.offsetInSentence === 'number'
  );
}

export const isSecretRequest = (message: unknown): message is SecretRequest =>
  ['secret:set', 'secret:clear', 'secret:status', 'secret:test'].includes(typeOf(message) as string);

export const isCacheRequest = (message: unknown): message is CacheRequest =>
  ['cache:status', 'cache:clear'].includes(typeOf(message) as string);
