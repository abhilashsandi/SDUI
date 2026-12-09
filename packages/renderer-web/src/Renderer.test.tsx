import { act, cleanup, fireEvent, render, screen as page } from '@testing-library/react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { formSpec, handlers, spec, stack, text } from './Renderer.fixtures.js';
import { registry } from './registry.js';
import { Renderer } from './Renderer.js';
import type { Registry } from './types.js';

afterEach(cleanup);

const offer = { offerId: 'o1', title: 'Free coffee', ctaLabel: 'View offer' };
const everyType = spec({
  root: stack(['text', 'image', 'button', 'field', 'v1', 'v2', 'header', 'empty']),
  text: text('text'),
  image: { type: 'Image', props: { url: 'https://cdn.example.com/a.png', alt: 'A picture' } },
  button: { type: 'Button', props: { label: 'Press me' } },
  field: { type: 'TextField', props: { formId: 'f', name: 'n', label: 'Name', value: 'Fixed' } },
  v1: { type: 'OfferCard', props: offer },
  v2: { type: 'OfferCardV2', props: { ...offer, title: 'Cheap books', badge: 'New' } },
  header: { type: 'SectionHeader', props: { title: 'Offers' } },
  empty: { type: 'EmptyState', props: { title: 'Nothing yet' } },
});

describe('components', () => {
  it('renders every catalog type with accessible names', () => {
    render(<Renderer spec={everyType} handlers={handlers()} />);
    expect(page.getByText('text text')).toBeTruthy();
    expect(page.getByRole('img', { name: 'A picture' })).toBeTruthy();
    expect(page.getByRole('button', { name: 'Press me' })).toBeTruthy();
    expect((page.getByRole('textbox', { name: 'Name' }) as HTMLInputElement).value).toBe('Fixed');
    expect(page.getByRole('article', { name: 'Free coffee' })).toBeTruthy();
    expect(page.getByRole('article', { name: 'Cheap books' })).toBeTruthy();
    expect(page.getByRole('heading', { name: 'Offers' })).toBeTruthy();
    expect(page.getByText('Nothing yet')).toBeTruthy();
  });

  it('server-renders the text and the form value from state', () => {
    const html = renderToString(<Renderer spec={everyType} handlers={handlers()} />);
    for (const word of ['text text', 'Press me', 'Free coffee', 'Offers', 'Nothing yet']) {
      expect(html).toContain(word);
    }
    expect(renderToString(<Renderer spec={formSpec} handlers={handlers()} />)).toContain('value="Asha"');
  });

  it('hydrates server HTML without differences', async () => {
    const recoverable = vi.fn();
    const container = document.createElement('div');
    container.innerHTML = renderToString(<Renderer spec={formSpec} handlers={handlers()} />);
    const root = await act(async () =>
      hydrateRoot(container, <Renderer spec={formSpec} handlers={handlers()} />, {
        onRecoverableError: recoverable,
      }),
    );
    expect(recoverable).not.toHaveBeenCalled();
    act(() => root.unmount());
  });

  it('runs a press, then its onSuccess', async () => {
    const navigate = vi.fn();
    const toast = vi.fn();
    const press = {
      action: 'toast',
      params: { message: 'Opening' },
      onSuccess: { action: 'navigate', params: { route: 'offerDetail', params: { offerId: 'o1' } } },
    };
    render(
      <Renderer
        spec={spec({ root: { type: 'OfferCardV2', props: offer, on: { press } } })}
        handlers={handlers({ navigate, toast })}
      />,
    );
    await act(async () => void fireEvent.click(page.getByRole('button', { name: 'View offer' })));
    expect(toast).toHaveBeenCalledWith('Opening', undefined);
    expect(navigate).toHaveBeenCalledWith('offerDetail', { offerId: 'o1' });
  });

  it('runs a list of actions in order', async () => {
    const order: string[] = [];
    const press = [{ action: 'track', params: { event: 'a' } }, { action: 'reload' }];
    render(
      <Renderer
        spec={spec({ root: { type: 'Button', props: { label: 'Go' }, on: { press } } })}
        handlers={handlers({ track: () => void order.push('track'), reload: () => void order.push('reload') })}
      />,
    );
    await act(async () => void fireEvent.click(page.getByRole('button', { name: 'Go' })));
    expect(order).toEqual(['track', 'reload']);
  });
});

describe('unknown and failing elements', () => {
  it('skips an unknown type and reports it', () => {
    const telemetry = vi.fn();
    const screen = spec({ root: stack(['new', 'last']), new: { type: 'Carousel', props: {} }, last: text('last') });
    render(<Renderer spec={screen} handlers={handlers()} telemetry={telemetry} />);
    expect(page.getByText('last text')).toBeTruthy();
    expect(telemetry).toHaveBeenCalledWith(expect.objectContaining({ type: 'node_unsupported', nodeId: 'new' }));
  });

  const broken = spec({
    root: stack(['before', 'bad', 'after']),
    before: text('before'),
    bad: { type: 'EmptyState', props: { title: 'x' } },
    after: text('after'),
  });
  const Throws = (): never => {
    throw new Error('boom');
  };

  it.each<[string, Registry]>([
    ['its render function', { ...registry, EmptyState: () => { throw new Error('boom'); } }],
    ['an element it returned', { ...registry, EmptyState: () => <Throws /> }],
  ])('hides only the element when %s throws', (_name, failing) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const telemetry = vi.fn();
    render(<Renderer spec={broken} handlers={handlers()} registry={failing} telemetry={telemetry} />);
    expect(page.getByText('before text')).toBeTruthy();
    expect(page.getByText('after text')).toBeTruthy();
    expect(telemetry).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'node_error', nodeId: 'bad', message: 'boom' }),
    );
    vi.restoreAllMocks();
  });

  it('contains a throwing render function on the server too', () => {
    const failing: Registry = { ...registry, EmptyState: () => { throw new Error('boom'); } };
    const html = renderToString(<Renderer spec={broken} handlers={handlers()} registry={failing} />);
    expect(html).toContain('before text');
    expect(html).toContain('after text');
  });

  it('does not loop forever on a cycle', () => {
    const screen = spec({ root: stack(['a']), a: { type: 'Stack', props: {}, children: ['root', 'b'] }, b: text('b') });
    render(<Renderer spec={screen} handlers={handlers()} />);
    expect(page.getByText('b text')).toBeTruthy();
  });
});

describe('forms', () => {
  it('sends what was typed and shows the field error', async () => {
    const callApi = vi.fn(async () => ({ ok: false as const, fieldErrors: { displayName: 'Required' } }));
    const toast = vi.fn();
    render(<Renderer spec={formSpec} handlers={handlers({ callApi, toast })} />);
    const input = page.getByRole('textbox', { name: 'Display name' }) as HTMLInputElement;
    expect(input.value).toBe('Asha');

    fireEvent.change(input, { target: { value: 'Ravi' } });
    await act(async () => void fireEvent.click(page.getByRole('button', { name: 'Save' })));

    expect(callApi).toHaveBeenCalledWith('profile.update', { displayName: 'Ravi' });
    expect(page.getByRole('alert').textContent).toBe('Required');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(toast).toHaveBeenCalledWith('Not saved', undefined);

    fireEvent.change(input, { target: { value: 'Ravi K' } });
    expect(page.queryByRole('alert')).toBeNull();
  });

  it('submits on Enter', async () => {
    const callApi = vi.fn(async () => ({ ok: true as const }));
    render(<Renderer spec={formSpec} handlers={handlers({ callApi })} />);
    await act(async () => void fireEvent.keyDown(page.getByRole('textbox'), { key: 'Enter' }));
    expect(callApi).toHaveBeenCalledWith('profile.update', { displayName: 'Asha' });
  });

  it('keeps what was typed when the server sends the screen again', () => {
    const view = render(<Renderer spec={formSpec} handlers={handlers()} />);
    const input = page.getByRole('textbox') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'Ravi' } });
    view.rerender(<Renderer spec={{ ...formSpec }} handlers={handlers()} />);
    expect(input.value).toBe('Ravi');
  });

  it('uses the newest handlers after an update', async () => {
    const first = vi.fn();
    const second = vi.fn();
    const screen = spec({ root: { type: 'Button', props: { label: 'Tell' }, on: { press: { action: 'toast', params: { message: 'hi' } } } } });
    const view = render(<Renderer spec={screen} handlers={handlers({ toast: first })} />);
    view.rerender(<Renderer spec={screen} handlers={handlers({ toast: second })} />);
    await act(async () => void fireEvent.click(page.getByRole('button', { name: 'Tell' })));
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledWith('hi', undefined);
  });

  it('keeps the screen when a call fails', async () => {
    const telemetry = vi.fn();
    const failing = handlers({ callApi: () => Promise.reject(new Error('offline')) });
    render(<Renderer spec={formSpec} handlers={failing} telemetry={telemetry} />);
    await act(async () => void fireEvent.click(page.getByRole('button', { name: 'Save' })));
    expect(page.getByRole('textbox')).toBeTruthy();
    expect(telemetry).toHaveBeenCalledWith(expect.objectContaining({ type: 'action_failed' }));
  });
});

describe('the json-render boundary', () => {
  it('ignores json-render fields and refuses its built-in actions', async () => {
    const telemetry = vi.fn();
    const press = { action: 'setState', params: { statePath: '/a', value: 1 } };
    const screen = spec({ root: { type: 'Button', props: { label: 'Set' }, on: { press }, visible: false } as never });
    render(<Renderer spec={screen} handlers={handlers()} telemetry={telemetry} />);
    expect(page.getByRole('button', { name: 'Set' })).toBeTruthy();
    expect(telemetry).toHaveBeenCalledWith(expect.objectContaining({ type: 'action_invalid', nodeId: 'root' }));
  });

  it('refuses expressions in props other than a field value', () => {
    const telemetry = vi.fn();
    const screen = spec({ root: stack(['bad', 'good']), bad: { type: 'Text', props: { text: { $state: '/x' } } }, good: text('good') }, { x: 'secret' });
    render(<Renderer spec={screen} handlers={handlers()} telemetry={telemetry} />);
    expect(page.queryByText('secret')).toBeNull();
    expect(telemetry).toHaveBeenCalledWith(expect.objectContaining({ type: 'node_invalid', nodeId: 'bad' }));
  });
});
