import type { ComponentProps } from '@sdui/schema';
import type { RenderNode } from '../types.js';

export const Button: RenderNode<ComponentProps<'Button'>> = ({ props, press }) => (
  <button
    type="button"
    className={`sdui-button sdui-button-${props.emphasis ?? 'primary'}`}
    disabled={props.disabled}
    onClick={press}
  >
    {props.label}
  </button>
);

export const TextField: RenderNode<ComponentProps<'TextField'>> = ({
  props,
  uid,
  field,
  submit,
}) => {
  const inputId = `${uid}-input`;
  const errorId = `${uid}-error`;
  const error = field?.error;
  return (
    <div className="sdui-field">
      <label htmlFor={inputId}>{props.label}</label>
      <input
        id={inputId}
        type="text"
        name={props.name}
        value={field?.value ?? ''}
        placeholder={props.placeholder}
        required={props.required}
        maxLength={props.maxLength}
        pattern={props.pattern}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        onChange={(event) => field?.change(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.nativeEvent.isComposing) submit?.();
        }}
      />
      {error && (
        <p id={errorId} role="alert" className="sdui-field-error">
          {error}
        </p>
      )}
    </div>
  );
};
