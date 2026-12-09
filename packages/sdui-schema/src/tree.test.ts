import { describe, expect, it } from 'vitest';
import { FieldErrorsResponse } from './field-errors.js';
import { validateProps } from './validate-props.js';

describe('TextField bounds', () => {
  const field = { formId: 'f', name: 'n', label: 'L' };

  it.each([
    [{ maxLength: 1000 }, true],
    [{ maxLength: 1001 }, false],
    [{ pattern: 'a'.repeat(200) }, true],
    [{ pattern: 'a'.repeat(201) }, false],
  ])('%j is valid: %s', (extra, valid) => {
    expect(validateProps('TextField', { ...field, ...extra }).success).toBe(valid);
  });
});

describe('FieldErrorsResponse', () => {
  it('maps field names to messages', () => {
    expect(FieldErrorsResponse.safeParse({ fieldErrors: { name: 'Required' } }).success).toBe(true);
    expect(FieldErrorsResponse.safeParse({ fieldErrors: { name: 1 } }).success).toBe(false);
  });
});
