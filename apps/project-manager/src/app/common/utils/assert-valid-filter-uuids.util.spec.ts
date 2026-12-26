import { assertValidFilterUuids } from './assert-valid-filter-uuids.util.js';

describe('assertValidFilterUuids', () => {
  const validId = '01900000-0000-7000-8000-000000000001';
  const secondValidId = '01900000-0000-7000-8000-000000000002';

  it('allows valid UUIDs, null checks, and unrelated filter branches', () => {
    expect(() => {
      assertValidFilterUuids(
        {
          state: { id: validId },
          assignee: { id: { $eq: null } },
          project: { id: { $in: [validId, null, secondValidId] } },
          $or: [
            { createdBy: { id: { $ne: validId } } },
            { $not: { state: { id: { $nin: [secondValidId] } } } },
          ],
          $and: [{ priority: { $eq: 1 } }],
        },
        ['state.id', 'assignee.id', 'project.id', 'createdBy.id'],
        `statusId:${validId} assigneeId:null projectId:"${secondValidId}" "statusId:plain text"`,
        ['statusId', 'assigneeId', 'projectId', 'createdById'],
      );
    }).not.toThrow();
  });

  it('allows null or empty inputs', () => {
    expect(() => {
      assertValidFilterUuids(null, ['state.id']);
    }).not.toThrow();
    expect(() => {
      assertValidFilterUuids(undefined, ['state.id']);
    }).not.toThrow();
    expect(() => {
      assertValidFilterUuids({}, []);
    }).not.toThrow();
  });

  it('rejects non-UUID strings, quoted "null", and invalid comma/quote operands in queries', () => {
    for (const invalidFilter of [
      { state: { id: 'not-a-uuid' } },
      { assignee: { id: { $eq: 'bad' } } },
      { project: { id: { $in: [validId, 'bad'] } } },
      { createdBy: { id: { $nin: ['bad'] } } },
      { $or: [{ state: { id: 'bad' } }] },
      { $and: [{ assignee: { id: { $ne: 123 } } }] },
      { $not: { project: { id: { $eq: 'bad' } } } },
    ]) {
      expect(() => {
        assertValidFilterUuids(invalidFilter, [
          'state.id',
          'assignee.id',
          'project.id',
          'createdBy.id',
        ]);
      }).toThrow(
        expect.objectContaining({ extensions: { code: 'BAD_USER_INPUT' } }),
      );
    }

    for (const badQuery of [
      'statusId:not-a-uuid',
      '-assigneeId:"bad"',
      '(createdById:abc)',
      'statusId:"null"',
      `statusId:"${validId}\\"not-a-uuid"`,
      `statusId:${validId},bad`,
    ]) {
      expect(() => {
        assertValidFilterUuids(null, ['state.id'], badQuery, [
          'statusId',
          'assigneeId',
          'createdById',
        ]);
      }).toThrow(
        expect.objectContaining({ extensions: { code: 'BAD_USER_INPUT' } }),
      );
    }
  });
});
