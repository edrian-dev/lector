// The contract between the content script and the service worker.
import type { PhraseAnalysis } from '../core/analyze';
import type { Attribution } from '../core/dictionary';
import type { Query, Resolution } from '../core/resolve';

export interface LookupRequest extends Query {
  type: 'lookup';
}

export interface PhraseRequest {
  type: 'lookup-phrase';
  frase: string;
}

export interface SearchRequest {
  type: 'lookup-search';
  texto: string;
}

type Answered<T> = { ok: true; result: T; atribuciones: Attribution[] } | { ok: false; error: string };

export type LookupResponse = Answered<Resolution>;
export type PhraseResponse = Answered<PhraseAnalysis>;

export function isPhraseRequest(message: unknown): message is PhraseRequest {
  const request = message as Partial<PhraseRequest> | null;
  return request?.type === 'lookup-phrase' && typeof request.frase === 'string' && request.frase.length <= 300;
}

export function isSearchRequest(message: unknown): message is SearchRequest {
  const request = message as Partial<SearchRequest> | null;
  return request?.type === 'lookup-search' && typeof request.texto === 'string' && request.texto.length <= 200;
}

export function isLookupRequest(message: unknown): message is LookupRequest {
  const request = message as Partial<LookupRequest> | null;
  return (
    request?.type === 'lookup' &&
    typeof request.palabra === 'string' &&
    typeof request.oracion === 'string' &&
    typeof request.offsetInSentence === 'number'
  );
}
