import { FieldErrorsResponse } from '@sdui/schema';
import { describe, expect, it } from 'vitest';
import { setup } from '../test-app.fixtures.js';

const update = '/v1/actions/profile.update';

describe('POST /v1/actions/:endpointId', () => {
  it('updates the profile', async () => {
    const { post, java } = setup();
    const response = await post(update, { displayName: '  Ravi ' });
    expect(response.status).toBe(200);
    expect(java.calls).toEqual([
      { method: 'PATCH', path: '/profiles/user-1', body: { displayName: 'Ravi' } },
    ]);
  });

  it.each([
    ['missing', {}, { displayName: 'Required' }],
    ['blank', { displayName: '   ' }, { displayName: 'Required' }],
    ['too long', { displayName: 'x'.repeat(41) }, { displayName: 'Must be at most 40 characters' }],
    ['not text', { displayName: 7 }, { displayName: 'Must be text' }],
    ['unexpected', { displayName: 'A', tier: 'premium' }, { tier: 'Not allowed' }],
  ])('answers 422 for a %s field without calling Java', async (_name, body, fieldErrors) => {
    const { post, java } = setup();
    const response = await post(update, body);
    expect(response.status).toBe(422);
    expect(FieldErrorsResponse.parse(await response.json())).toEqual({ fieldErrors });
    expect(java.calls).toEqual([]);
  });

  it.each(['nope', 'toString', '__proto__'])('answers 404 for "%s" (INV-11)', async (id) => {
    const { post, java } = setup();
    expect((await post(`/v1/actions/${id}`, {})).status).toBe(404);
    expect(java.calls).toEqual([]);
  });

  it.each(['{', '[]', 'null', '"x"'])('answers 400 for the body %s', async (body) => {
    expect((await setup().post(update, body)).status).toBe(400);
  });

  it('rejects a huge body', async () => {
    const response = await setup().post(update, { displayName: 'x'.repeat(20_000) });
    expect(response.status).toBe(413);
  });

  it('claims an offer for the signed-in user', async () => {
    const { post, java } = setup();
    const response = await post('/v1/actions/offers.claim', { offerId: 'offer-coffee' });
    expect(response.status).toBe(200);
    expect(java.calls[0]?.body).toEqual({ userId: 'user-1' });
    expect((await post('/v1/actions/offers.claim', { offerId: 'gone' })).status).toBe(404);
    expect((await post('/v1/actions/offers.claim', { offerId: '..' })).status).toBe(422);
  });

  it('answers 502 when Java fails', async () => {
    const { post, java } = setup();
    java.status = 503;
    expect((await post(update, { displayName: 'A' })).status).toBe(502);
  });
});
