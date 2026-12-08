export interface FieldDefaults {
  formId: string;
  name: string;
  value: string;
}

export interface FormStore {
  subscribe(listener: () => void): () => void;
  /** Replaces the server values. What the user typed stays. */
  setFields(fields: readonly FieldDefaults[]): void;
  getValue(formId: string, name: string): string;
  setValue(formId: string, name: string, value: string): void;
  getError(formId: string, name: string): string | undefined;
  /** Replaces all errors of one form. */
  setErrors(formId: string, errors: Record<string, string>): void;
  /** Every field of the form: what the user typed, else the server value. */
  getValues(formId: string): Record<string, string>;
}

const keyOf = (formId: string, name: string) => JSON.stringify([formId, name]);

/** Values and errors per `formId`. Maps, so no field name can reach an object prototype. */
export function createFormStore(initial: readonly FieldDefaults[] = []): FormStore {
  let fields: readonly FieldDefaults[] = initial;
  const edits = new Map<string, string>();
  const errors = new Map<string, Map<string, string>>();
  const listeners = new Set<() => void>();
  const changed = () => listeners.forEach((listener) => listener());

  const getValue = (formId: string, name: string) =>
    edits.get(keyOf(formId, name)) ??
    fields.find((field) => field.formId === formId && field.name === name)?.value ??
    '';

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setFields(next) {
      fields = next;
      changed();
    },
    getValue,
    setValue(formId, name, value) {
      edits.set(keyOf(formId, name), value);
      errors.get(formId)?.delete(name);
      changed();
    },
    getError: (formId, name) => errors.get(formId)?.get(name),
    setErrors(formId, next) {
      errors.set(formId, new Map(Object.entries(next)));
      changed();
    },
    getValues: (formId) =>
      Object.fromEntries(
        fields
          .filter((field) => field.formId === formId)
          .map((field) => [field.name, getValue(formId, field.name)]),
      ),
  };
}
