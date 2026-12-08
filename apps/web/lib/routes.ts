import type { Route } from '@sdui/schema';

type Params = Record<string, string>;

function withQuery(path: string, params: Params): string {
  const query = new URLSearchParams(params).toString();
  return query ? `${path}?${query}` : path;
}

/** This client's page for each route in the contract. */
const paths: Record<Route, (params: Params) => string> = {
  home: (params) => withQuery('/', params),
  offers: (params) => withQuery('/offers', params),
  offerDetail: ({ offerId, ...rest }) =>
    // "." and ".." would be resolved away from the path.
    offerId && !/^\.+$/.test(offerId)
      ? withQuery(`/offers/${encodeURIComponent(offerId)}`, rest)
      : '/offers',
  profile: (params) => withQuery('/profile', params),
};

export function toPath(route: Route, params: Params = {}): string {
  return paths[route](params);
}
