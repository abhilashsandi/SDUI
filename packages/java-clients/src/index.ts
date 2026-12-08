import createClient, { type Client, type ClientOptions } from 'openapi-fetch';
import type { components as OffersComponents, paths as OffersPaths } from './generated/offers.js';
import type {
  components as ProfileComponents,
  paths as ProfilePaths,
} from './generated/profile.js';

export type OffersClient = Client<OffersPaths>;
export type ProfileClient = Client<ProfilePaths>;
export type ServiceClientOptions = ClientOptions & { baseUrl: string };

export type Offer = OffersComponents['schemas']['Offer'];
export type OfferList = OffersComponents['schemas']['OfferList'];
export type Claim = OffersComponents['schemas']['Claim'];
export type Profile = ProfileComponents['schemas']['Profile'];

export function createOffersClient(options: ServiceClientOptions): OffersClient {
  return createClient<OffersPaths>(options);
}

export function createProfileClient(options: ServiceClientOptions): ProfileClient {
  return createClient<ProfilePaths>(options);
}
