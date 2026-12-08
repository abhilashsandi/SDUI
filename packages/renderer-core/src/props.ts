import { validateProps } from '@sdui/schema';

export type NodeProps =
  | { ok: true; props: Record<string, unknown>; ignored: string[] }
  | { ok: false; message: string };

/**
 * Validates a node's props on the client. Keys this build does not know are ignored, so an
 * additive server change (INV-13) does not blank the node on an older client.
 */
export function readProps(type: string, props: Record<string, unknown>): NodeProps {
  const first = validateProps(type, props);
  if (first.success) return { ok: true, props: first.data, ignored: [] };

  const ignored = first.error.issues.flatMap((issue) =>
    issue.code === 'unrecognized_keys' && issue.path.length === 0 ? issue.keys : [],
  );
  if (ignored.length > 0) {
    const known = Object.fromEntries(
      Object.entries(props).filter(([key]) => !ignored.includes(key)),
    );
    const second = validateProps(type, known);
    if (second.success) return { ok: true, props: second.data, ignored };
  }
  const message = first.error.issues
    .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
    .join('; ');
  return { ok: false, message };
}
