import type { ComponentProps } from '@sdui/schema';
import type { RenderNode } from '../types.js';
import { color } from './tokens.js';

const TAGS = { display: 'h1', title: 'h2', body: 'p', label: 'p', caption: 'p' } as const;

export const Text: RenderNode<ComponentProps<'Text'>> = ({ props }) => {
  const typography = props.typography ?? 'body';
  const Tag = TAGS[typography];
  return (
    <Tag className={`sdui-text sdui-text-${typography}`} style={{ color: color(props.color) }}>
      {props.text}
    </Tag>
  );
};

export const Image: RenderNode<ComponentProps<'Image'>> = ({ props }) => (
  <img
    className={`sdui-image sdui-image-${props.aspect ?? 'wide'}`}
    src={props.url}
    alt={props.alt}
  />
);
