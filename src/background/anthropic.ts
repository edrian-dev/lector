// The only place that talks to Anthropic, with the user's own key, through the
// official SDK. Its error messages are never passed on: they could quote what
// was sent.
import Anthropic from '@anthropic-ai/sdk';
import { jsonSchemaOutputFormat } from '@anthropic-ai/sdk/helpers/json-schema';
import { ChooserError, type ChooserInput, type SenseChooser } from '../core/model/chooser';
import { interpret } from '../core/model/interpret';
import { buildPrompt } from '../core/model/prompt';
import type { Modelo } from '../core/model/settings';

const FORMAT = jsonSchemaOutputFormat({
  type: 'object',
  properties: { indice: { type: 'integer' } },
  required: ['indice'],
  additionalProperties: false,
} as const);

export function describeError(error: unknown): string {
  // A timeout is a kind of connection error.
  if (error instanceof Anthropic.APIConnectionError || error instanceof Anthropic.APIUserAbortError) {
    return 'Sin conexión con el modelo.';
  }
  if (!(error instanceof Anthropic.APIError)) return 'No se pudo consultar al modelo.';
  const { status, type, apiMessage } = error;
  if (status === 401 || status === 403) return 'Clave inválida o sin permiso.';
  if (status === 402 || type === 'billing_error' || (status === 400 && /credit balance/i.test(apiMessage ?? ''))) {
    return 'Sin créditos en la cuenta de Anthropic.';
  }
  if (status === 404) return 'El modelo elegido no está disponible para esta clave.';
  if (status === 429) return 'Límite de Anthropic alcanzado. Inténtalo más tarde.';
  if (status === 400) return 'Anthropic rechazó la consulta.';
  return 'No se pudo consultar al modelo.';
}

/** `parse()` rejects this way when the text is not the JSON it asked for. */
const isUnparsed = (error: unknown): boolean =>
  error instanceof Anthropic.AnthropicError &&
  !(error instanceof Anthropic.APIError) &&
  error.message.startsWith('Failed to parse structured output');

function requestFor(input: ChooserInput): Parameters<Anthropic['messages']['parse']>[0] & {
  output_config: { format: typeof FORMAT };
} {
  const { system, content } = buildPrompt(input);
  // Haiku answers without thinking. The others always think, and refuse the
  // setting that would turn it off.
  const quick = input.modelo === 'claude-haiku-5-5';
  return {
    model: input.modelo,
    max_tokens: quick ? 64 : 2048,
    system,
    messages: [{ role: 'user', content }],
    output_config: { effort: 'low', format: FORMAT },
    ...(quick ? { thinking: { type: 'disabled' } } : {}),
  };
}

export interface AnthropicConfig {
  apiKey(): Promise<string | null>;
  baseURL: string;
  /** Replaced in the unit tests. */
  fetch?: typeof fetch;
}

export function createAnthropic({ apiKey, baseURL, fetch }: AnthropicConfig) {
  // A client per call, so that a changed or deleted key counts at once.
  async function client(): Promise<Anthropic> {
    const key = await apiKey();
    if (!key) throw new ChooserError('No hay ninguna clave guardada.');
    return new Anthropic({
      apiKey: key,
      authToken: null,
      // The service worker is the extension's own context, not a web page.
      dangerouslyAllowBrowser: true,
      baseURL,
      maxRetries: 1,
      timeout: 15_000,
      logLevel: 'off',
      ...(fetch ? { fetch } : {}),
    });
  }

  const chooser: SenseChooser = async (input) => {
    const api = await client();
    try {
      const response = await api.messages.parse(requestFor(input), { signal: input.signal });
      return { indice: interpret(response, input.candidatos.length) };
    } catch (error) {
      if (isUnparsed(error)) return { indice: null };
      throw new ChooserError(describeError(error));
    }
  };

  /** Costs nothing: it only reads the description of a model. */
  async function check(modelo: Modelo): Promise<void> {
    const api = await client();
    try {
      await api.models.retrieve(modelo);
    } catch (error) {
      throw new ChooserError(describeError(error));
    }
  }

  return { chooser, check };
}
