# Adding a renderer (React Native / Expo)

A renderer turns the same screen JSON into another platform's UI. This guide covers what you reuse,
what you write, and how you prove it behaves like the web renderer.

This repository has no mobile code. **Every Expo, Expo Router and React Native snippet below is a
sketch that has not been run.** Names imported from `@sdui/*` are real exports.

## What you reuse and what you write

| From | You reuse |
| --- | --- |
| `@sdui/schema` | `ScreenEnvelope`, `EnvelopeSpec`, `UpdateRequired`, `FieldErrorsResponse`, `SCHEMA_VERSION`, `Route`, `ComponentType`, `ComponentProps` |
| `@sdui/schema/caps` | `createCapsManifest` (Node only: build time, never in the app) |
| `@sdui/schema/contract` | `rendererContractCases` (tests only) |
| `@sdui/renderer-core` | `sanitizeSpec`, `createActionHandlers`, `stateChanges`, `formErrorsPath`, `ActionHandlers`, `safeTelemetry` and their types |
| `@json-render/react-native` | json-render's renderer, state store and providers for React Native |

Screens are json-render specs (ADR 029), so json-render draws them on every platform. You write:
one component per catalog type, a registry, a small `<Renderer>` around json-render, the action
handlers, the BFF client and the contract adapter. `@sdui/renderer-web` is DOM code; do not import
it. Its `Renderer.tsx`, `Node.tsx` and `ErrorBoundary.tsx` are the reference for the React parts.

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

`sanitizeSpec` checks a screen before json-render sees it: json-render trusts its input. It leaves
out unknown types, invalid props and invalid actions, stops loops and repeated children, and lists
what it did in `issues`. `createActionHandlers` gives json-render one handler per action name. It
checks the params again and calls your `ActionHandlers`, and a failed `callApi` puts field errors
in state and throws, so that json-render runs `onError`.

The sketch below assumes `@json-render/react-native` exports the same `Renderer`,
`JSONUIProvider`, `createStateStore` and hooks as `@json-render/react`. **Not run**: check its API
for the version you install.

```tsx
// Renderer.tsx
import {
  createStateStore,
  JSONUIProvider,
  Renderer as JsonRenderer,
  useBoundProp,
  useStateValue,
  type ComponentRenderProps,
} from '@json-render/react-native';
import {
  createActionHandlers,
  formErrorsPath,
  safeTelemetry,
  sanitizeSpec,
  type ActionHandlers,
  type Telemetry,
} from '@sdui/renderer-core';
import type { EnvelopeSpec } from '@sdui/schema';
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Text } from 'react-native';
import type { Registry, RenderNode } from './types';

const RegistryContext = createContext<Registry>({});

interface RendererProps {
  spec: EnvelopeSpec;
  registry: Registry;
  handlers: ActionHandlers;
  telemetry?: Telemetry;
}

/** Give it a `key` per screen. `handlers` and `telemetry` are read once, so keep them stable. */
export function Renderer({ spec, registry, handlers, telemetry }: RendererProps) {
  const safe = useMemo(
    () => sanitizeSpec(spec, (type) => Object.hasOwn(registry, type)),
    [spec, registry],
  );
  const [{ store, actions, report }] = useState(() => {
    const report = safeTelemetry(telemetry);
    const store = createStateStore(structuredClone(safe.state));
    return { store, report, actions: createActionHandlers({ state: store, handlers, telemetry: report }) };
  });
  useEffect(() => safe.issues.forEach(report), [safe, report]);

  // json-render looks up every type in this map; all of them go through Node.
  const components = useMemo(
    () => Object.fromEntries(Object.keys(registry).map((type) => [type, Node])),
    [registry],
  );
  if (safe.root === undefined) return <Text>There is nothing to show on this screen.</Text>;
  return (
    <RegistryContext value={registry}>
      <JSONUIProvider registry={components} store={store} handlers={actions}>
        <JsonRenderer spec={{ root: safe.root, elements: safe.elements }} registry={components} />
      </JSONUIProvider>
    </RegistryContext>
  );
}

/** Calls the render function for the type, with the field's value and error from state. */
function Node({ element, children, on, bindings }: ComponentRenderProps) {
  const registry = useContext(RegistryContext);
  const { formId = '', name = '', value: raw } = element.props as Record<string, unknown> as {
    formId?: string;
    name?: string;
    value?: unknown;
  };
  const isField = element.type === 'TextField';
  const [value, setValue] = useBoundProp<string>(
    typeof raw === 'string' ? raw : undefined,
    isField ? bindings?.value : undefined,
  );
  const error = useStateValue<string>(isField ? formErrorsPath(formId, name) : '/sduiNothing');
  const handler = (event: string) => (on(event).bound ? () => on(event).emit() : undefined);
  const render = registry[element.type as keyof Registry] as RenderNode<Record<string, unknown>>;
  return render({
    props: element.props,
    press: handler('press'),
    submit: handler('submit'),
    field: isField ? { value: value ?? '', error, change: setValue } : undefined,
    children,
  });
}
```

The web renderer also catches errors per element (a `try` around the render function and an error
boundary), keeps what the user typed when the server sends the screen again (`stateChanges`), and
reads the latest handlers through a ref. Copy them if your app needs them.

## 4. Actions with Expo Router

The screen names an intent; your app decides what it means. json-render runs lists of actions,
`onSuccess` and `onError`, and fills in `$state`. `createActionHandlers` checks params, sends
`callApi`, puts field errors in state and stops double presses. You implement seven functions. This map assumes the files `app/index.tsx`, `app/offers/index.tsx`,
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
- An unpublished or missing hash gets the baseline: the first catalog of schema version 2.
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
suite imports no test runner and no UI library. It covers every catalog type and action, lists
of actions and `onSuccess`, unknown types, invalid and unknown props, loops, a throwing component,
forms and field errors. A catalog type or action without a fixture fails it.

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
        spec={screen.spec}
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

`createHandlersFor` turns each `ActionHandlers` call into `host.perform({ action, params })` or
`host.callApi`, as `handlersFor` does in the web test. `perceivable` walks the rendered tree and
joins text, `accessibilityLabel`s of pictures and input values.

## Checklist

1. A component for every type in `COMPONENT_TYPES`, listed in `componentTypes`.
2. All contract cases pass.
3. The caps manifest is generated by the build and published to `apps/bff/caps`.
4. Every `Route` has a screen, and `update_required` shows an update prompt.
5. Tried on a real device: URLs, images, forms, back navigation.
