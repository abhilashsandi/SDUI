# Adding a renderer (React Native / Expo)

A renderer turns the same screen JSON into another platform's UI. This guide covers what you reuse,
what you write, and how you prove it behaves like the web renderer.

This repository has no mobile code. **Every Expo, Expo Router and React Native snippet below is a
sketch that has not been run.** Names imported from `@sdui/*` are real exports.

## What you reuse and what you write

| From | You reuse |
| --- | --- |
| `@sdui/schema` | `ScreenEnvelope`, `UpdateRequired`, `FieldErrorsResponse`, `SCHEMA_VERSION`, `Route`, `ComponentType`, `ComponentProps` |
| `@sdui/schema/caps` | `createCapsManifest` (Node only: build time, never in the app) |
| `@sdui/schema/contract` | `rendererContractCases` (tests only) |
| `@sdui/renderer-core` | `planScreen`, `createFormStore`, `createDispatcher`, `ActionHandlers`, `safeTelemetry` and their types |

You write: one component per catalog type, a registry, a small `<Renderer>`, the action handlers,
the BFF client and the contract adapter. `@sdui/renderer-web` is DOM code; do not import it. Its
`Renderer.tsx`, `Node.tsx` and `ErrorBoundary.tsx` are the reference for the React parts.

`renderer-core` has no DOM dependency, enforced by lint (INV-16).

## 1. Runtime requirements

- `@sdui/schema` checks URLs with the standard `URL` class (`hostname`, `port`, `username`).
  Expo's built-in `URL` is
  [documented as the standard API](https://docs.expo.dev/versions/latest/sdk/expo/). Bare React
  Native needs a polyfill. With an incomplete `URL`, every image and `openUrl` is rejected.
- Not verified on Hermes: the `\p{Cc}` regular expression in `sdui-schema/src/url.ts`, and
  `Object.hasOwn`. The contract suite runs in Node, so also try a screen on a device.

## 2. Registry

Keep the list of types in a file with no React Native import, because the caps script (step 5)
loads it in Node.

```ts
// component-types.ts
import type { ComponentType } from '@sdui/schema';

export const componentTypes = [
  'Stack',
  'Text',
  'Image',
  'Button',
  'TextField',
  'OfferCard',
  'OfferCardV2',
  'SectionHeader',
  'EmptyState',
] as const satisfies readonly ComponentType[];
```

```ts
// types.ts
import type { ComponentProps, ComponentType } from '@sdui/schema';
import type { ReactNode } from 'react';

export interface RenderContext<P> {
  props: P;
  children: ReactNode;
  press: (() => void) | undefined;
  submit: (() => void) | undefined;
  /** Set for TextField only. */
  field: { value: string; error: string | undefined; change(value: string): void } | undefined;
}

/** A plain function without hooks, so that `<Node>` can catch what it throws. */
export type RenderNode<P> = (context: RenderContext<P>) => ReactNode;

export type Registry = { [T in ComponentType]?: RenderNode<ComponentProps<T>> };
```

`registry.ts` maps each name to a component and ends with
`satisfies Record<(typeof componentTypes)[number], unknown>`, so the list and the registry cannot
drift. Props arrive validated. Style props are token names (`gap: 'md'`, `color: 'primary'`): map
them to your theme.

## 3. Renderer

`planScreen` decides what each node becomes: itself, its fallback or nothing. It handles unknown
types, invalid props, unknown props, invalid actions and unsound trees, and lists what it did in
`plan.issues`. Your renderer only draws `plan.nodes`, starting at `plan.root`.

```tsx
// Renderer.tsx
import {
  createDispatcher,
  createFormStore,
  planScreen,
  safeTelemetry,
  type ActionHandlers,
  type PlannedNode,
  type ScreenPlan,
  type Telemetry,
} from '@sdui/renderer-core';
import type { ScreenEnvelope } from '@sdui/schema';
import {
  Component,
  Fragment,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { Text } from 'react-native';
import type { Registry, RenderNode } from './types';

interface Shared {
  plan: ScreenPlan;
  registry: Registry;
  forms: ReturnType<typeof createFormStore>;
  dispatch: ReturnType<typeof createDispatcher>;
  report: Telemetry;
}

interface RendererProps {
  screen: ScreenEnvelope;
  registry: Registry;
  handlers: ActionHandlers;
  telemetry?: Telemetry;
}

/** Give it a `key` per screen. `handlers` and `telemetry` are read once, so keep them stable. */
export function Renderer({ screen, registry, handlers, telemetry }: RendererProps) {
  const plan = useMemo(
    () => planScreen(screen, (type) => Object.hasOwn(registry, type)),
    [screen, registry],
  );
  const [{ forms, dispatch, report }] = useState(() => {
    const store = createFormStore(plan.fields);
    const safe = safeTelemetry(telemetry);
    return {
      forms: store,
      report: safe,
      dispatch: createDispatcher({ forms: store, handlers, telemetry: safe }),
    };
  });
  useEffect(() => {
    forms.setFields(plan.fields);
    plan.issues.forEach(report);
  }, [plan, forms, report]);

  if (plan.root === undefined) return <Text>There is nothing to show on this screen.</Text>;
  return <Node id={plan.root} shared={{ plan, registry, forms, dispatch, report }} />;
}

function Node({ id, shared }: { id: string; shared: Shared }) {
  const node = shared.plan.nodes.get(id);
  if (!node) return null;
  const replacement = node.errorFallback ? (
    <Node id={node.errorFallback} shared={shared} />
  ) : null;
  const failed = (error: unknown) =>
    shared.report({ type: 'node_error', nodeId: id, nodeType: node.type, message: String(error) });
  return (
    <Boundary replacement={replacement} onError={failed}>
      <Content node={node} shared={shared} />
    </Boundary>
  );
}

function Content({ node, shared }: { node: PlannedNode; shared: Shared }) {
  const { forms, dispatch, registry } = shared;
  const { formId = '', name = '' } = node.props as { formId?: string; name?: string };
  const isField = node.type === 'TextField';
  const readValue = () => (isField ? forms.getValue(formId, name) : '');
  const readError = () => (isField ? forms.getError(formId, name) : undefined);
  const value = useSyncExternalStore(forms.subscribe, readValue, readValue);
  const error = useSyncExternalStore(forms.subscribe, readError, readError);

  const render = registry[node.type as keyof Registry] as RenderNode<Record<string, unknown>>;
  const { press, submit } = node.events;
  return (
    <Fragment>
      {render({
        props: node.props,
        press: press && (() => void dispatch(press)),
        submit: submit && (() => void dispatch(submit)),
        field: isField
          ? { value, error, change: (next) => forms.setValue(formId, name, next) }
          : undefined,
        children: node.children.map((child) => <Node key={child} id={child} shared={shared} />),
      })}
    </Fragment>
  );
}

/** One failing node is replaced by its fallback; the rest of the screen stays. */
class Boundary extends Component<
  { replacement: ReactNode; onError(error: unknown): void; children: ReactNode },
  { failed: boolean }
> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch(error: unknown) {
    this.props.onError(error);
  }
  override render() {
    return this.state.failed ? this.props.replacement : this.props.children;
  }
}
```

The web renderer also reads the latest handlers through a ref, and gives a failed node another try
when a new screen arrives. Copy both if your app needs them.

## 4. Actions with Expo Router

The screen names an intent; your app decides what it means. `createDispatcher` already handles
`sequence`, `callApi` with `onSuccess` and `onError`, form values, field errors and double presses.
You implement seven functions. This map assumes the files `app/index.tsx`, `app/offers/index.tsx`,
`app/offers/[offerId].tsx` and `app/profile.tsx`. **Not run.**

```ts
// handlers.ts
import type { ActionHandlers } from '@sdui/renderer-core';
import type { Route } from '@sdui/schema';
import * as Linking from 'expo-linking';
import { router, type Href } from 'expo-router';

type Params = Record<string, string>;

/** `Record<Route, …>` stops compiling when the contract gains a route. */
const hrefs: Record<Route, (params: Params) => Href> = {
  home: (params) => ({ pathname: '/', params }),
  offers: (params) => ({ pathname: '/offers', params }),
  offerDetail: (params) =>
    params.offerId ? { pathname: '/offers/[offerId]', params } : '/offers',
  profile: (params) => ({ pathname: '/profile', params }),
};

export function createHandlers(app: {
  toast: ActionHandlers['toast'];
  track: ActionHandlers['track'];
  reload: ActionHandlers['reload'];
  callApi: ActionHandlers['callApi'];
}): ActionHandlers {
  return {
    ...app,
    navigate: (route, params = {}) => router.push(hrefs[route](params)),
    openUrl: async (url) => {
      await Linking.openURL(url);
    },
    dismiss: () => (router.canGoBack() ? router.back() : router.replace('/')),
  };
}
```

| Action | Web today | Expo sketch |
| --- | --- | --- |
| `navigate` | Next `router.push` | `router.push` |
| `openUrl` | `window.open` | `Linking.openURL` |
| `dismiss` | history back, else `/` | `router.back`, else `router.replace('/')` |
| `reload` | refetch the screen | refetch the screen |
| `toast`, `track` | toast region, analytics adapter | your own |
| `callApi` | `POST /v1/actions/:endpointId` | the same request |

Screens say how they want to be shown in `presentation` (`screen`, `modal` or `sheet`). The web
app ignores it; a native app can map it to Expo Router's screen options.

## 5. Caps manifest

The BFF downgrades each screen to what the client declares (ADR 016). Generate the manifest from
your type list at build time, as `apps/web/scripts/caps.mjs` does. **Not run** for a native app; it
assumes `apps/mobile/scripts/caps.mts`, run with `tsx`.

```ts
// scripts/caps.mts
import { writeFile } from 'node:fs/promises';
import { createCapsManifest } from '@sdui/schema/caps';
import { componentTypes } from '../component-types';

const manifest = createCapsManifest(componentTypes);
const json = `${JSON.stringify(manifest, null, 2)}\n`;
await writeFile(new URL('../caps-manifest.json', import.meta.url), json);
if (process.argv.includes('--publish')) {
  await writeFile(new URL(`../../bff/caps/${manifest.hash}.json`, import.meta.url), json);
}
```

- Publish **before** the build ships, and keep old files while old installs exist. Store apps stay
  installed far longer than a web build stays open.
- An unpublished or missing hash gets the baseline, the v1 catalog.
- The hash covers the schema version and the set of types, so two apps with the same set share a
  file.

## 6. Talking to the BFF

There is no shared client package. `apps/web/lib/api.ts` is the reference.

- `GET /v1/screens/:id` (`:id` is a `Route`), with `Authorization: Bearer <token>`,
  `X-SDUI-Schema: <SCHEMA_VERSION>` and `X-SDUI-Caps: <manifest hash>`.
- Check the body with `UpdateRequired.safeParse` first. If it matches, ask the user to update and
  drop any saved copy of that screen. Otherwise parse it with `ScreenEnvelope`.
- `POST /v1/actions/:endpointId` with a JSON body. A 422 body is a `FieldErrorsResponse`; return it
  from `callApi` as `{ ok: false, fieldErrors }`.
- Locally, `POST /v1/dev/token` issues a token. A real app needs a real identity provider and
  secure token storage.
- A device cannot reach `localhost` on your computer: use its network address.

## 7. Contract suite

`rendererContractCases()` returns named cases. Each rejects when your renderer misbehaves. The
suite imports no test runner and no UI library. It covers every catalog type and action type,
unknown types, invalid and unknown props, a throwing component, forms and field errors. A catalog
or action type without a fixture fails it.

You supply a `RendererAdapter`:

| Member | Does |
| --- | --- |
| `render(screen, { host, failingType })` | Renders the screen. Routes actions to `host.perform` and `host.callApi`, telemetry to `host.report`. Makes the component for `failingType` throw |
| `visibleText()` | One string of everything the user can read or hear, in screen order: texts, labels, button names, field values and errors, picture descriptions |
| `press(label)` | Presses the control with that name, and waits for the actions to finish |
| `change(label, value)` | Types into the field with that label |
| `submit(label)` | Presses the keyboard's submit key in that field |
| `unmount()` | Cleans up |

The web adapter in `packages/renderer-web/src/contract.test.tsx` is the working example. With React
Native Testing Library it would look like this. **Not run**: check its calls against the version
you install.

```tsx
// contract.test.tsx
import { rendererContractCases, type RendererAdapter } from '@sdui/schema/contract';
import { act, fireEvent, render } from '@testing-library/react-native';
import { createHandlersFor, perceivable } from './contract-support';
import { registry } from './registry';
import { Renderer } from './Renderer';

const settle = (interaction: () => void) =>
  act(async () => {
    interaction();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

const nativeAdapter: RendererAdapter = {
  async render(screen, { host, failingType }) {
    const failing = () => {
      throw new Error('contract failure');
    };
    const view = render(
      <Renderer
        screen={screen}
        registry={failingType ? { ...registry, [failingType]: failing } : registry}
        handlers={createHandlersFor(host)}
        telemetry={host.report}
      />,
    );
    return {
      visibleText: () => perceivable(view.toJSON()),
      press: (label) => settle(() => fireEvent.press(view.getByRole('button', { name: label }))),
      change: (label, value) =>
        settle(() => fireEvent.changeText(view.getByLabelText(label), value)),
      submit: (label) => settle(() => fireEvent(view.getByLabelText(label), 'submitEditing')),
      unmount: () => view.unmount(),
    };
  },
};

describe('renderer-native meets the renderer contract', () => {
  for (const { name, run } of rendererContractCases()) it(name, () => run(nativeAdapter));
});
```

`createHandlersFor` turns each `ActionHandlers` call into `host.perform({ type, ... })` or
`host.callApi`, as `handlersFor` does in the web test. `perceivable` walks the rendered tree and
joins text, `accessibilityLabel`s of pictures and input values.

## Checklist

1. A component for every type in `COMPONENT_TYPES`, listed in `componentTypes`.
2. All contract cases pass.
3. The caps manifest is generated by the build and published to `apps/bff/caps`.
4. Every `Route` has a screen, and `update_required` shows an update prompt.
5. Tried on a real device: URLs, images, forms, back navigation.
