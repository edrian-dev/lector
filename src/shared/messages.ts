// The contract between the content script and the service worker.
import type { Attribution } from '../core/dictionary';
import type { Query, Resolution } from '../core/resolve';

export interface LookupRequest extends Query {
  type: 'lookup';
}

export type LookupResponse =
  | { ok: true; result: Resolution; atribuciones: Attribution[] }
  | { ok: false; error: string };

export function isLookupRequest(message: unknown): message is LookupRequest {
  const request = message as Partial<LookupRequest> | null;
  return (
    request?.type === 'lookup' &&
    typeof request.palabra === 'string' &&
    typeof request.oracion === 'string' &&
    typeof request.offsetInSentence === 'number'
  );
}
