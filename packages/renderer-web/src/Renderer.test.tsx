import { act, cleanup, fireEvent, render, screen as page } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { envelope, formScreen, handlers, stack, text } from './Renderer.fixtures.js';
import { registry } from './registry.js';
import { Renderer } from './Renderer.js';
import type { Registry } from './types.js';

afterEach(cleanup);

const offer = { offerId: 'o1', title: 'Free coffee', ctaLabel: 'View offer' };
const everyType = envelope({
  root: stack(['text', 'image', 'button', 'field', 'v1', 'v2', 'header', 'empty']),
  text: text('text'),
  image: {
    id: 'image',
    type: 'Image',
    props: { url: 'https://cdn.example.com/a.png', alt: 'A picture' },
  },
  button: { id: 'button', type: 'Button', props: { label: 'Press me' } },
  field: { id: 'field', type: 'TextField', props: { formId: 'f', name: 'n', label: 'Name' } },
  v1: { id: 'v1', type: 'OfferCard', props: offer },
  v2: { id: 'v2', type: 'OfferCardV2', props: { ...offer, title: 'Cheap books', badge: 'New' } },
  header: { id: 'header', type: 'SectionHeader', props: { title: 'Offers' } },
  empty: { id: 'empty', type: 'EmptyState', props: { title: 'Nothing yet' } },
});

describe('components', () => {
  it('renders every catalog type with accessible names', () => {
    render(<Renderer screen={everyType} handlers={handlers()} />);
    expect(page.getByText('text text')).toBeTruthy();
    expect(page.getByRole('img', { name: 'A picture' })).toBeTruthy();
    expect(page.getByRole('button', { name: 'Press me' })).toBeTruthy();
    expect(page.getByRole('textbox', { name: 'Name' })).toBeTruthy();
    expect(page.getByRole('article', { name: 'Free coffee' })).toBeTruthy();
    expect(page.getByRole('article', { name: 'Cheap books' })).toBeTruthy();
    expect(page.getByRole('heading', { name: 'Offers' })).toBeTruthy();
    expect(page.getByText('Nothing yet')).toBeTruthy();
  });

  it('server-renders the text', () => {
    const html = renderToString(<Renderer screen={everyType} handlers={handlers()} />);
    for (const word of ['text text', 'Press me', 'Free coffee', 'Offers', 'Nothing yet']) {
      expect(html).toContain(word);
    }
  });

  it('dispatches a press', () => {
    const navigate = vi.fn();
    const screen = envelope({
      root: {
        id: 'root',
        type: 'OfferCardV2',
        props: offer,
        on: { press: { type: 'navigate', route: 'offerDetail', params: { offerId: 'o1' } } },
      },
    });
    render(<Renderer screen={screen} handlers={handlers({ navigate })} />);
    fireEvent.click(page.getByRole('button', { name: 'View offer' }));
    expect(navigate).toHaveBeenCalledWith('offerDetail', { offerId: 'o1' });
  });
});

describe('unknown and failing nodes', () => {
  it('renders the fallback of an unknown type, skips one without, and reports both', () => {
    const telemetry = vi.fn();
    const screen = envelope({
      root: stack(['new', 'gone', 'last']),
      new: { id: 'new', type: 'Carousel', props: {}, fallback: 'old' },
      old: text('old'),
      gone: { id: 'gone', type: 'Carousel', props: {} },
      last: text('last'),
    });
    render(<Renderer screen={screen} handlers={handlers()} telemetry={telemetry} />);
    expect(page.getByText('old text')).toBeTruthy();
    expect(page.getByText('last text')).toBeTruthy();
    expect(telemetry).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'node_unsupported', nodeId: 'gone' }),
    );
  });

  const broken = envelope({
    root: stack(['before', 'bad', 'after']),
    before: text('before'),
    bad: { id: 'bad', type: 'EmptyState', props: { title: 'x' }, fallback: 'spare' },
    spare: text('spare'),
    after: text('after'),
  });
  const Throws = (): never => {
    throw new Error('boom');
  };

  it.each<[string, Registry]>([
    [
      'its render function',
      {
        ...registry,
        EmptyState: () => {
          throw new Error('boom');
        },
      },
    ],
    ['an element it returned', { ...registry, EmptyState: () => <Throws /> }],
  ])('replaces only the node when %s throws', (_name, failing) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const telemetry = vi.fn();
    render(
      <Renderer screen={broken} handlers={handlers()} registry={failing} telemetry={telemetry} />,
    );
    for (const word of ['before text', 'spare text', 'after text']) {
      expect(page.getByText(word)).toBeTruthy();
    }
    expect(telemetry).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'node_error', nodeId: 'bad', message: 'boom' }),
    );
    vi.restoreAllMocks();
  });

  it('contains a throwing render function on the server too', () => {
    const failing: Registry = {
      ...registry,
      EmptyState: () => {
        throw new Error('boom');
      },
    };
    const html = renderToString(
      <Renderer screen={broken} handlers={handlers()} registry={failing} />,
    );
    expect(html).toContain('before text');
    expect(html).toContain('spare text');
    expect(html).toContain('after text');
  });
});

describe('forms', () => {
  it('submits what was typed and shows the field error', async () => {
    const callApi = vi.fn(async () => ({
      ok: false as const,
      fieldErrors: { displayName: 'Required' },
    }));
    const toast = vi.fn();
    render(<Renderer screen={formScreen} handlers={handlers({ callApi, toast })} />);
    const input = page.getByRole('textbox', { name: 'Display name' }) as HTMLInputElement;
    expect(input.value).toBe('Asha');

    fireEvent.change(input, { target: { value: '' } });
    await act(async () => void fireEvent.click(page.getByRole('button', { name: 'Save' })));

    expect(callApi).toHaveBeenCalledWith('profile.update', { displayName: '' });
    expect(page.getByRole('alert').textContent).toBe('Required');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe(page.getByRole('alert').id);
    expect(toast).toHaveBeenCalledWith('Not saved', undefined);
  });

  it('submits on Enter', async () => {
    const callApi = vi.fn(async () => ({ ok: true as const }));
    render(<Renderer screen={formScreen} handlers={handlers({ callApi })} />);
    await act(async () => void fireEvent.keyDown(page.getByRole('textbox'), { key: 'Enter' }));
    expect(callApi).toHaveBeenCalledWith('profile.update', { displayName: 'Asha' });
  });

  it('keeps the screen when a handler fails', async () => {
    const telemetry = vi.fn();
    const failing = handlers({ callApi: () => Promise.reject(new Error('offline')) });
    render(<Renderer screen={formScreen} handlers={failing} telemetry={telemetry} />);
    await act(async () => void fireEvent.click(page.getByRole('button', { name: 'Save' })));
    expect(page.getByRole('textbox')).toBeTruthy();
    expect(telemetry).toHaveBeenCalledWith(expect.objectContaining({ type: 'action_failed' }));
  });
});
