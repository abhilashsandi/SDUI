import { pino, type DestinationStream, type Logger } from 'pino';
import type { Env } from './env.js';

export function createLogger(level: Env['LOG_LEVEL'], destination?: DestinationStream): Logger {
  return pino({ level, base: { service: 'bff' } }, destination);
}
