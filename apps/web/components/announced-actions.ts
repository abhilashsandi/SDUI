import type { ActionHandlers } from '@sdui/renderer-core';
import { useSyncExternalStore } from 'react';
import { useToast } from './toaster';

const never = () => () => {};

/** False in server HTML and during hydration: controls do not respond until then. */
export const useInteractive = () =>
  useSyncExternalStore(
    never,
    () => true,
    () => false,
  );

/** For pages that show components only: actions say what they would do, and do nothing. */
export function useAnnouncedActions(): ActionHandlers {
  const toast = useToast();
  return {
    navigate: (route) => toast(`Action: navigate to ${route}`),
    openUrl: (url) => toast(`Action: open ${url}`),
    track: (event) => toast(`Action: track ${event}`),
    reload: () => toast('Action: reload'),
    toast,
    dismiss: () => toast('Action: dismiss'),
    callApi: async (endpoint) => {
      toast(`Action: call ${endpoint}`);
      return { ok: true };
    },
  };
}
