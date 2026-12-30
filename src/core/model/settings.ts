// Settings of the optional model-assisted sense selection. The API key is not
// one of them: it lives apart and never leaves this browser through them.

export const MODELOS = ['claude-haiku-5-5', 'claude-sonnet-5-6', 'claude-opus-5-6'] as const;
export type Modelo = (typeof MODELOS)[number];

export const DEFAULT_MODELO: Modelo = 'claude-haiku-5-5';

export interface ModelSettings {
  activo: boolean;
  modelo: Modelo;
}

export const defaultModelSettings = (): ModelSettings => ({ activo: false, modelo: DEFAULT_MODELO });

export const isModelo = (value: unknown): value is Modelo => (MODELOS as readonly unknown[]).includes(value);
