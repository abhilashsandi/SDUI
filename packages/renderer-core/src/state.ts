/** What the action handlers need from json-render's state store. */
export interface StateAccess {
  get(path: string): unknown;
  set(path: string, value: unknown): void;
}

/** Where a form's errors from the backend go: `/formErrors/<formId>/<field>`. */
export const formErrorsPath = (formId: string, name?: string) =>
  name === undefined ? `/formErrors/${formId}` : `/formErrors/${formId}/${name}`;

/** Every leaf of a state object as a JSON Pointer. Arrays count as leaves. */
export function flattenState(value: unknown, path = ''): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return path ? { [path]: value } : {};
  }
  return Object.assign(
    {},
    ...Object.entries(value).map(([key, item]) => flattenState(item, `${path}/${key}`)),
  );
}

/**
 * The changes that turn the server's previous state into its new state. Applied to the store,
 * they update what the server changed and keep what the user typed elsewhere.
 */
export function stateChanges(previous: unknown, next: unknown): Record<string, unknown> {
  const before = flattenState(previous);
  const after = flattenState(next);
  const changes: Record<string, unknown> = {};
  for (const path of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (before[path] !== after[path]) changes[path] = after[path];
  }
  return changes;
}
