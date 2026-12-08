import type { Action, Screen } from '@sdui/schema';
import type { ScreenContent } from '../content/schema.js';
import { DISPLAY_NAME_MAX, type SafeProfile } from '../loaders/profile.js';
import { assembleScreen, button, node, single, type Section } from './node.js';

export const PROFILE_TEMPLATE_REV = 'profile-2';

export function buildProfile(
  { profile }: { profile: SafeProfile | undefined },
  { sections, copy }: ScreenContent<'profile'>,
): Screen {
  const save: Action = {
    type: 'callApi',
    endpoint: 'profile.update',
    formId: 'profile',
    onSuccess: [{ type: 'toast', message: copy.savedToast, color: 'success' }, { type: 'reload' }],
    onError: [{ type: 'toast', message: copy.failedToast, color: 'danger' }],
  };

  const form = (): Section => {
    const header = node('profile-title', 'Text', { text: copy.title, typography: 'display' });
    if (!profile) {
      const empty = node('profile-unavailable', 'EmptyState', {
        title: copy.unavailableTitle,
        message: copy.unavailableMessage,
      });
      return { children: [header.id, empty.id], nodes: [header, empty] };
    }
    const name = node(
      'profile-name',
      'TextField',
      {
        formId: 'profile',
        name: 'displayName',
        label: copy.nameLabel,
        value: profile.displayName,
        required: true,
        maxLength: DISPLAY_NAME_MAX,
      },
      // A client that cannot show the form must ask for an update (INV-7).
      { on: { submit: save }, critical: true },
    );
    const submit = { ...button('profile-save', copy.saveButton, save, 'primary'), critical: true };
    return { children: [header.id, name.id, submit.id], nodes: [header, name, submit] };
  };

  const build: Record<(typeof sections)[number], () => Section> = {
    form,
    home: () =>
      single(button('home-button', copy.homeButton, { type: 'navigate', route: 'home' })),
  };
  return assembleScreen(
    'profile',
    PROFILE_TEMPLATE_REV,
    sections.map((name) => build[name]()),
  );
}
