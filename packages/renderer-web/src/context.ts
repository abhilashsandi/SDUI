import type { Telemetry } from '@sdui/renderer-core';
import { createContext, useContext } from 'react';
import type { Registry } from './types.js';

export interface RendererContextValue {
  registry: Registry;
  telemetry: Telemetry;
}

export const RendererContext = createContext<RendererContextValue | null>(null);

export function useRenderer(): RendererContextValue {
  const value = useContext(RendererContext);
  if (!value) throw new Error('A node must be inside <Renderer>');
  return value;
}
