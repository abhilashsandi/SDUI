import type { ComponentType } from '@sdui/schema';
import { Image, Text } from './components/content.js';
import { Button, TextField } from './components/controls.js';
import { EmptyState, SectionHeader, Stack } from './components/layout.js';
import { OfferCard, OfferCardV2 } from './components/offers.js';
import type { Registry } from './types.js';

/** What this client can render. The caps manifest is generated from these keys. */
export const registry = {
  Stack,
  Text,
  Image,
  Button,
  TextField,
  OfferCard,
  OfferCardV2,
  SectionHeader,
  EmptyState,
} satisfies Required<Registry>;

export const registeredTypes = Object.keys(registry) as ComponentType[];
