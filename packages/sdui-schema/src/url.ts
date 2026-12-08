import { z } from 'zod';
import { CDN_HOSTS, OPEN_URL_HOSTS } from './allowlists.js';

// Backslashes, spaces and control characters are read differently by different URL parsers.
const AMBIGUOUS = /[\p{Cc}\s\\]/u;

function isAllowedUrl(value: string, hosts: readonly string[]): boolean {
  if (!value.startsWith('https://') || AMBIGUOUS.test(value)) return false;
  try {
    const url = new URL(value);
    return !url.username && !url.password && !url.port && hosts.includes(url.hostname);
  } catch {
    return false;
  }
}

function allowedUrl(hosts: readonly string[]) {
  return z
    .string()
    .max(2048)
    .refine((value) => isAllowedUrl(value, hosts), {
      message: `must be an https URL on one of: ${hosts.join(', ')}`,
    });
}

export const CdnUrl = allowedUrl(CDN_HOSTS);
export const ExternalUrl = allowedUrl(OPEN_URL_HOSTS);
