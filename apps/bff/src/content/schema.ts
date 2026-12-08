import { z } from 'zod';

/*
 * The shape of the KV content per screen. Every value has a default, so the file may override
 * only what it needs, and `parse({})` is the built-in default screen content.
 */
const copy = (fallback: string) => z.string().trim().min(1).max(300).default(fallback);

function sections<const T extends readonly [string, ...string[]]>(names: T) {
  return z
    .array(z.enum(names))
    .min(1)
    .refine((list) => new Set(list).size === list.length, 'sections must not repeat')
    .default([...names]);
}

const offerList = {
  offersTitle: copy('Offers for you'),
  offersEmptyTitle: copy('No offers yet'),
  offersEmptyMessage: copy('Check back soon.'),
  offersUnavailableTitle: copy('Offers are unavailable'),
  offersUnavailableMessage: copy('Please try again shortly.'),
  offerCta: copy('View offer'),
  /** `{date}` is replaced on the server. */
  offerExpires: copy('Ends {date}'),
};

function screen<S extends z.ZodType, C extends z.ZodRawShape>(sectionList: S, copyShape: C) {
  return z.strictObject({
    sections: sectionList,
    copy: z.strictObject(copyShape).prefault({} as never),
  });
}

export const contentSchemas = {
  home: screen(sections(['greeting', 'offers', 'profile']), {
    /** `{name}` is replaced on the server. */
    greeting: copy('Welcome back, {name}'),
    greetingAnonymous: copy('Welcome back'),
    /** Shown by variant `b` only. */
    greetingSubtitle: copy('Here is what is new for you'),
    ...offerList,
    allOffersButton: copy('See all offers'),
    profileButton: copy('Your profile'),
  }),
  offers: screen(sections(['offers', 'home']), {
    ...offerList,
    offersTitle: copy('All offers'),
    homeButton: copy('Back to home'),
  }),
  offerDetail: screen(sections(['offer', 'claim', 'back']), {
    offerExpires: copy('Ends {date}'),
    claimButton: copy('Claim offer'),
    claimedToast: copy('Offer claimed'),
    claimFailedToast: copy('We could not claim this offer'),
    backButton: copy('Back to offers'),
    notFoundTitle: copy('Offer not found'),
    notFoundMessage: copy('It may have expired.'),
    unavailableTitle: copy('This offer is unavailable'),
    unavailableMessage: copy('Please try again shortly.'),
  }),
  profile: screen(sections(['form', 'home']), {
    title: copy('Your profile'),
    nameLabel: copy('Display name'),
    saveButton: copy('Save'),
    savedToast: copy('Profile saved'),
    failedToast: copy('Profile not saved'),
    homeButton: copy('Back to home'),
    unavailableTitle: copy('Your profile is unavailable'),
    unavailableMessage: copy('Please try again shortly.'),
  }),
};

export type ScreenId = keyof typeof contentSchemas;
export type ScreenContent<T extends ScreenId> = z.infer<(typeof contentSchemas)[T]>;
