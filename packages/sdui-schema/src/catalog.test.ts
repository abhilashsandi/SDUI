import { describe, expect, it } from 'vitest';
import { COMPONENT_TYPES } from './catalog.js';
import { validateProps } from './validate-props.js';

const cdn = 'https://cdn.example.com/a.png';
const offer = { offerId: 'o-1', title: 'Offer', ctaLabel: 'View' };

const valid: Record<string, Record<string, unknown>> = {
  Stack: { direction: 'vertical', gap: 'md', padding: 'lg', background: 'default' },
  Text: { text: 'Hello', typography: 'body', color: 'muted' },
  Image: { url: cdn, alt: 'A', aspect: 'wide' },
  Button: { label: 'Go', emphasis: 'primary' },
  TextField: {
    formId: 'f',
    name: 'email',
    label: 'Email',
    value: { $bindState: '/f/email' },
    required: true,
    pattern: '.+@.+',
  },
  OfferCard: offer,
  OfferCardV2: { ...offer, imageUrl: cdn, badge: 'New' },
  SectionHeader: { title: 'Offers' },
  EmptyState: { title: 'Nothing yet' },
};

describe('validateProps', () => {
  it.each(COMPONENT_TYPES)('accepts valid %s props', (type) => {
    expect(validateProps(type, valid[type]).success).toBe(true);
  });

  it.each<[string, string, Record<string, unknown>]>([
    ['a pixel value', 'Stack', { gap: '16px' }],
    ['a pixel number', 'Stack', { padding: 16 }],
    ['a hex color', 'Text', { text: 'x', color: '#ff0000' }],
    ['a hex background', 'Stack', { background: '#fff' }],
    ['an unknown prop', 'Text', { text: 'x', style: { margin: 0 } }],
    ['a class name', 'Button', { label: 'Go', className: 'btn' }],
    ['an invalid pattern', 'TextField', { formId: 'f', name: 'n', label: 'N', pattern: '(' }],
    ['a read-only state value', 'TextField', { formId: 'f', name: 'n', label: 'N', value: { $state: '/f/n' } }],
    ['a bad state path', 'TextField', { formId: 'f', name: 'n', label: 'N', value: { $bindState: 'f.n' } }],
    ['state in another prop', 'Text', { text: { $state: '/a' } }],
  ])('rejects %s (INV-18)', (_name, type, props) => {
    expect(validateProps(type, props).success).toBe(false);
  });

  it.each([
    ['Image', { url: 'https://images.example.net/a.png', alt: '' }],
    ['Image', { url: 'http://cdn.example.com/a.png', alt: '' }],
    ['OfferCardV2', { ...offer, imageUrl: 'https://www.example.com/a.png' }],
  ])('rejects an off-allowlist image on %s (INV-2)', (type, props) => {
    expect(validateProps(type, props).success).toBe(false);
  });

  it.each(['Video', 'toString', '__proto__'])('rejects the unknown type %s', (type) => {
    expect(validateProps(type, {}).success).toBe(false);
  });
});
