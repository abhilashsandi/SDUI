import type { ComponentProps } from '@sdui/schema';
import type { RenderNode } from '../types.js';
import { color, space } from './tokens.js';

const ALIGN = { start: 'flex-start', center: 'center', end: 'flex-end', stretch: 'stretch' };

export const Stack: RenderNode<ComponentProps<'Stack'>> = ({ props, children }) => (
  <div
    className="sdui-stack"
    style={{
      flexDirection: props.direction === 'horizontal' ? 'row' : 'column',
      gap: space(props.gap),
      padding: space(props.padding),
      alignItems: props.align && ALIGN[props.align],
      // `inverse` is a text color; as a background it needs the opposite text color.
      background: props.background && color(props.background),
      color: props.background === 'inverse' ? 'var(--sdui-color-surface)' : undefined,
    }}
  >
    {children}
  </div>
);

export const SectionHeader: RenderNode<ComponentProps<'SectionHeader'>> = ({ props }) => (
  <header className="sdui-section-header">
    <h2>{props.title}</h2>
    {props.subtitle && <p>{props.subtitle}</p>}
  </header>
);

export const EmptyState: RenderNode<ComponentProps<'EmptyState'>> = ({ props }) => (
  <div className="sdui-empty">
    <p className="sdui-empty-title">{props.title}</p>
    {props.message && <p>{props.message}</p>}
  </div>
);
