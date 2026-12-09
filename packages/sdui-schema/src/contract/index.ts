/*
 * Entry point `@sdui/schema/contract`: the behaviour every renderer must have. It is not part of
 * the main entry point, so apps do not bundle it. It needs no test runner or UI library:
 *
 *   for (const { name, run } of rendererContractCases()) test(name, () => run(adapter));
 */
import { COMPONENT_TYPES } from '../catalog.js';
import { ACTION_NAMES } from '../actions.js';
import { actionCases } from './action-cases.js';
import type { ContractCase } from './adapter.js';
import { robustnessCases } from './robustness-cases.js';
import { typeCases } from './type-cases.js';

export type * from './adapter.js';
export { ContractFailure } from './harness.js';

export interface ContractOptions {
  /** Defaults to every catalog type. The suite's own tests override it. */
  componentTypes?: readonly string[];
  /** Defaults to every action name. */
  actionNames?: readonly string[];
}

export function rendererContractCases({
  componentTypes = COMPONENT_TYPES,
  actionNames = ACTION_NAMES,
}: ContractOptions = {}): ContractCase[] {
  return [...typeCases(componentTypes), ...robustnessCases(), ...actionCases(actionNames)];
}
