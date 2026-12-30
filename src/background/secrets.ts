// The API key, seen from the options page: it goes in, and only its presence and
// last characters ever come out. Nothing here logs or quotes it. The caller has
// already checked who is asking.
import { ChooserError } from '../core/model/chooser';
import { keyProblem, lastFour } from '../core/model/secret';
import type { SecretAnswer, SecretRequest } from '../shared/model-messages';

export interface SecretDeps {
  read(): Promise<string | null>;
  write(key: string): Promise<void>;
  remove(): Promise<void>;
  /** Settles once content scripts have been shut out of the storage. */
  restricted: Promise<unknown>;
  /** Verifies the saved key; rejects with a `ChooserError`. */
  check(): Promise<void>;
  /** Turns the feature off. */
  disable(): Promise<void>;
}

const status = (key: string | null): SecretAnswer => ({
  ok: true,
  presente: key !== null,
  ultimos4: key === null ? '' : lastFour(key),
});

const fail = (error: string): SecretAnswer => ({ ok: false, error });

export function createSecretHandler({ read, write, remove, restricted, check, disable }: SecretDeps) {
  async function run(request: SecretRequest): Promise<SecretAnswer> {
    switch (request.type) {
      case 'secret:set': {
        const key = typeof request.clave === 'string' ? request.clave.trim() : request.clave;
        const problem = keyProblem(key);
        if (problem) return fail(problem);
        // Fails closed: without the restriction a page script of ours could read it.
        try {
          await restricted;
        } catch {
          return fail('Este navegador no permite proteger la clave. Actualízalo.');
        }
        await write(key);
        return status(key);
      }
      case 'secret:clear':
        await remove();
        // So that a key saved later does not start sending on its own.
        await disable();
        return status(null);
      case 'secret:status':
        return status(await read());
      case 'secret:test': {
        const key = await read();
        if (key === null) return fail('Guarda una clave antes de probarla.');
        await check();
        return status(key);
      }
    }
  }

  return (request: SecretRequest): Promise<SecretAnswer> =>
    run(request).catch((error: unknown) =>
      fail(error instanceof ChooserError ? error.message : 'No se pudo completar la operación.'),
    );
}
