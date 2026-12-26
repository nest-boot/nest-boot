import {
  createServerEnv,
  databaseUrlFor,
  restoreEnv,
  setTestEnv,
} from '../server-runtime.fixture.js';

describe('PostgreSQL test runtime', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('isolates database and both queues even with an inherited scheduler prefix', () => {
    vi.stubEnv('SCHEDULE_QUEUE_PREFIX', 'parent-scheduler');
    vi.stubEnv('DB_URL', 'parent-url');
    vi.stubEnv('PORT', undefined);
    const oldEnv = new Map<string, string | undefined>();
    const name = 'isolated_example';
    const url = databaseUrlFor(name);
    try {
      setTestEnv(oldEnv, name, url);
      process.env.PORT = '12345';
      const child = createServerEnv();
      expect(new URL(child.DATABASE_URL ?? '').pathname).toBe(
        '/isolated_example',
      );
      expect(child.DB_URL).toBeUndefined();
      expect(child.QUEUE_PREFIX).toBe(name);
      expect(child.SCHEDULE_QUEUE_PREFIX).toBe(name);
    } finally {
      restoreEnv(oldEnv);
    }
    expect(process.env.SCHEDULE_QUEUE_PREFIX).toBe('parent-scheduler');
    expect(process.env.DB_URL).toBe('parent-url');
    expect(process.env.PORT).toBeUndefined();
  });

  it('keeps the worker manifest and runner flags out of the child process', () => {
    vi.stubEnv('SERVER_E2E_RUNTIME_MANIFEST', 'parent-only');
    vi.stubEnv('SERVER_E2E_SUITE_COUNT', '5');
    vi.stubEnv('VITEST_WORKER_ID', '4');
    const child = createServerEnv();
    expect(child.SERVER_E2E_RUNTIME_MANIFEST).toBeUndefined();
    expect(child.SERVER_E2E_SUITE_COUNT).toBeUndefined();
    expect(child.VITEST_WORKER_ID).toBeUndefined();
    expect(process.env.SERVER_E2E_RUNTIME_MANIFEST).toBe('parent-only');
  });
});
