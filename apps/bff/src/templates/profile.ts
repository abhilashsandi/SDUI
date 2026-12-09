import type { Action, Screen } from '@sdui/schema';
import type { ScreenContent } from '../content/schema.js';
import { DISPLAY_NAME_MAX, type SafeProfile } from '../loaders/profile.js';
import { assembleScreen, button, navigate, node, single, type Section } from './node.js';

export const PROFILE_TEMPLATE_REV = 'profile-2';

export function buildProfile(
  { profile }: { profile: SafeProfile | undefined },
  { sections, copy }: ScreenContent<'profile'>,
): Screen {
  const save: Action = {
    action: 'callApi',
    params: {
      endpoint: 'profile.update',
      formId: 'profile',
      body: { displayName: { $state: '/profile/displayName' } },
    },
    onSuccess: {
      action: 'toast',
      params: { message: copy.savedToast, color: 'success' },
      onSuccess: { action: 'reload' },
    },
    onError: { action: 'toast', params: { message: copy.failedToast, color: 'danger' } },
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
        value: { $bindState: '/profile/displayName' },
        required: true,
        maxLength: DISPLAY_NAME_MAX,
      },
      { on: { submit: save } },
    );
    const submit = button('profile-save', copy.saveButton, save, 'primary');
    return { children: [header.id, name.id, submit.id], nodes: [header, name, submit] };
  };

  const build: Record<(typeof sections)[number], () => Section> = {
    form,
    home: () =>
      single(button('home-button', copy.homeButton, navigate('home'))),
  };
  // What the user types goes into state, and Save sends it from there.
  return assembleScreen(
    'profile',
    PROFILE_TEMPLATE_REV,
    sections.map((name) => build[name]()),
    profile && { profile: { displayName: profile.displayName } },
  );
}
