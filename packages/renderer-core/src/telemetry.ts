export type TelemetryType =
  /** The client has no component for this node type. */
  | 'node_unsupported'
  /** The node's props failed validation. */
  | 'node_invalid'
  /** The node was left out: missing, referenced twice or nested too deeply. */
  | 'node_dropped'
  /** The node's component threw while rendering. */
  | 'node_error'
  /** Props this client does not know were ignored (a newer server). */
  | 'props_ignored'
  | 'action_invalid'
  | 'action_failed';

export interface TelemetryEvent {
  type: TelemetryType;
  nodeId?: string;
  nodeType?: string;
  message?: string;
}

export type Telemetry = (event: TelemetryEvent) => void;

/** Reporting must never break rendering or an action. */
export function safeTelemetry(telemetry: Telemetry | undefined): Telemetry {
  return (event) => {
    try {
      telemetry?.(event);
    } catch {
      // The reporter failed; there is nothing safe left to report it to.
    }
  };
}
