import { DeadlockException } from '@mikro-orm/core';

import { retryOnDeadlock } from './retry-on-deadlock.util.js';

it('starts a fresh write once when the database detects a deadlock', async () => {
  const deadlock = new DeadlockException(new Error('deadlock'));
  const write = vi
    .fn()
    .mockRejectedValueOnce(deadlock)
    .mockResolvedValueOnce('committed');
  await expect(retryOnDeadlock(write)).resolves.toBe('committed');
  expect(write).toHaveBeenCalledTimes(2);
});

it('propagates other failures and stops after the second deadlock', async () => {
  for (const [error, attempts] of [
    [new Error('upload failed'), 1],
    [new DeadlockException(new Error('deadlock')), 2],
  ] as const) {
    const write = vi.fn().mockRejectedValue(error);
    await expect(retryOnDeadlock(write)).rejects.toBe(error);
    expect(write).toHaveBeenCalledTimes(attempts);
  }
});
