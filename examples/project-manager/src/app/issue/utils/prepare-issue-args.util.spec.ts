import { authorize } from '@nest-boot/auth';

import { IssueLabel } from '@/app/issue-label/entities/issue-label.entity.js';

import type { IssueCountArgs } from '../dtos/issue-count.args.js';
import { prepareIssueArgs } from './prepare-issue-args.util.js';

vi.mock('@nest-boot/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@nest-boot/auth')>();
  return {
    ...actual,
    authorize: vi.fn(),
  };
});

describe('prepareIssueArgs', () => {
  const validId = '01900000-0000-7000-8000-000000000001';

  beforeEach(() => {
    vi.mocked(authorize).mockReset();
  });

  it('normalizes search queries and checks IssueLabel authorization only when label filters are used', () => {
    expect(
      prepareIssueArgs({
        includeArchived: false,
        includeTrashed: false,
        query: '  #7  ',
      }),
    ).toEqual({
      includeArchived: false,
      includeTrashed: false,
      query: '(number:7 OR 7)',
    });
    expect(authorize).not.toHaveBeenCalled();

    expect(
      prepareIssueArgs({
        includeArchived: false,
        includeTrashed: false,
        filter: { status: { id: validId } },
        query: `label_id:${validId}`,
      }),
    ).toEqual({
      includeArchived: false,
      includeTrashed: false,
      filter: { status: { id: validId } },
      query: `label_id:${validId}`,
    });
    expect(authorize).toHaveBeenCalledExactlyOnceWith('read', IssueLabel);
  });

  it('rejects invalid relation UUIDs, filter values, and query clauses', () => {
    const invalidCases: Partial<IssueCountArgs>[] = [
      { filter: { status: { id: 'not-a-uuid' } } },
      { filter: { parent: { id: 'not-a-uuid' } } },
      { query: 'parent_id:not-a-uuid' },
      { query: 'cycle_id:not-a-uuid' },
      { filter: { cycle: { id: 'not-a-uuid' } } },
      {
        filter: {
          status: { type: 'INVALID' },
        } as unknown as IssueCountArgs['filter'],
      },
      { query: 'priority:999999999999' },
    ];
    for (const badArgs of invalidCases) {
      expect(() =>
        prepareIssueArgs({
          includeArchived: false,
          includeTrashed: false,
          ...badArgs,
        }),
      ).toThrow(
        expect.objectContaining({ extensions: { code: 'BAD_USER_INPUT' } }),
      );
    }
  });
});
