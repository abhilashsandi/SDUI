import type { Dispatch, FormStore, ScreenPlan, Telemetry } from '@sdui/renderer-core';
import { createContext, useContext } from 'react';
import type { Registry } from './types.js';

export interface RendererContextValue {
  plan: ScreenPlan;
  registry: Registry;
  forms: FormStore;
  dispatch: Dispatch;
  telemetry: Telemetry;
}

export const RendererContext = createContext<RendererContextValue | null>(null);

export function useRenderer(): RendererContextValue {
  const value = useContext(RendererContext);
  if (!value) throw new Error('<Node> must be inside <Renderer>');
  return value;
}
