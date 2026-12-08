import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Redis } from './client.js';
import { guarded, HUNG_COOLDOWN_MS } from './guard.js';

const timedOut = () => Promise.reject(new Error('Command timed out'));
const ok = () => Promise.resolve('OK');

describe('Redis guard', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('refuses commands after a timeout, then lets one probe through at a time', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const run = guarded({} as Redis);
    await expect(run(ok)).resolves.toBe('OK');
    await expect(run(() => Promise.reject(new Error('refused')))).rejects.toThrow('refused');
    await expect(run(ok)).resolves.toBe('OK');

    await expect(run(timedOut)).rejects.toThrow('timed out');
    const command = vi.fn(ok);
    await expect(run(command)).rejects.toThrow('skipped');
    expect(command).not.toHaveBeenCalled();

    vi.setSystemTime(Date.now() + HUNG_COOLDOWN_MS);
    let answer: (value: string) => void = () => {};
    const probe = run(() => new Promise<string>((resolve) => (answer = resolve)));
    await expect(run(command)).rejects.toThrow('skipped');
    answer('OK');
    await expect(probe).resolves.toBe('OK');
    await expect(run(command)).resolves.toBe('OK');
  });

  it('is shared by every adapter on one client', () => {
    const redis = {} as Redis;
    expect(guarded(redis)).toBe(guarded(redis));
    expect(guarded(redis)).not.toBe(guarded({} as Redis));
  });
});
