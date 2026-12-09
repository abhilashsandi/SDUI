import { COMPONENT_TYPES } from '@sdui/schema';
import { componentDocs } from '../lib/playground/docs';
import { propsOf } from '../lib/playground/hints';

const reference = COMPONENT_TYPES.map((type) => ({ type, fields: propsOf(type) }));

/** The explanation below the editor. The component list comes from the contract. */
export function PlaygroundGuide() {
  return (
    <div className="playground-guide">
      <section aria-labelledby="guide-json">
        <h2 id="guide-json">How the JSON works</h2>
        <p>
          The server sends a screen as JSON, and the app draws it with components it already has.
          The JSON says what to show. It never contains code or styling. The screen itself is in{' '}
          <code>spec</code>, in the format of Vercel&apos;s json-render.
        </p>
        <dl>
          <dt>Elements are a flat list</dt>
          <dd>
            Every part of the screen sits in <code>elements</code> under its own name. Nothing is
            nested inside anything else.
          </dd>
          <dt>Names connect them</dt>
          <dd>
            The app starts at <code>root</code> and follows <code>children</code>, which lists names
            in the order they appear. Each element can be used once.
          </dd>
          <dt>Type and props describe one element</dt>
          <dd>
            <code>type</code> picks the component and <code>props</code> fills it in.
          </dd>
          <dt>Styles are names, not numbers</dt>
          <dd>
            Write <code>&quot;gap&quot;: &quot;lg&quot;</code>, not 24px. Each app decides what large
            means, so a phone and a website can differ.
          </dd>
          <dt>Actions say what a press does</dt>
          <dd>
            <code>on.press</code> holds an action from a fixed list, such as{' '}
            <code>{'{ "action": "toast", "params": { "message": "Hi" } }'}</code>. A list runs
            several in order. On this page most actions are only announced.
          </dd>
          <dt>State holds what is typed</dt>
          <dd>
            <code>state</code> keeps values while the screen is open. A text field uses{' '}
            <code>{'{ "$bindState": "/profile/displayName" }'}</code> as its value, and a call sends it
            with <code>{'{ "$state": "/profile/displayName" }'}</code>.
          </dd>
          <dt>Unknown types are left out</dt>
          <dd>If the app does not know a <code>type</code>, it leaves that element out.</dd>
        </dl>
      </section>

      <section aria-labelledby="guide-try">
        <h2 id="guide-try">Try this</h2>
        <p>Start from the offer screen.</p>
        <ol>
          <li>Change the title of the coffee card.</li>
          <li>
            Click on <code>badge</code>, then use Add in the help box to give the card an{' '}
            <code>expiresLabel</code>.
          </li>
          <li>
            Swap <code>heading</code> and <code>note</code> in the <code>children</code> of{' '}
            <code>page</code>.
          </li>
          <li>
            Misspell the <code>type</code> of the coffee card. The card disappears and the rest
            stays.
          </li>
        </ol>
        <h3>While editing</h3>
        <ul>
          <li>Suggestions appear when you type between quotes. Ctrl+Space opens them anywhere.</li>
          <li>Names and text need double quotes. Numbers, true and false do not.</li>
          <li>Put a comma between items, but not after the last one.</li>
          <li>Ctrl+Z undoes any change, including Reset. On a Mac, use Cmd+Z.</li>
        </ul>
      </section>

      <section aria-labelledby="guide-components" className="guide-components">
        <h2 id="guide-components">Components</h2>
        {reference.map(({ type, fields }) => (
          <details key={type}>
            <summary>
              <code>{type}</code> {componentDocs[type]}
            </summary>
            <dl>
              {fields.map(({ name, required, doc, options }) => (
                <div key={name}>
                  <dt>
                    <code>{name}</code>
                    {required && ' (required)'}
                  </dt>
                  <dd>
                    {doc}
                    {options.length > 0 && (
                      <>
                        {' '}
                        Use <code>{options.map(String).join(', ')}</code>.
                      </>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          </details>
        ))}
      </section>
    </div>
  );
}
