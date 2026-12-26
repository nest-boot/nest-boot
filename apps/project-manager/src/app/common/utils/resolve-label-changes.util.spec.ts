import { resolveLabelChanges } from './resolve-label-changes.util.js';

describe('resolveLabelChanges', () => {
  const labels = Array.from({ length: 100 }, (_, index) => ({
    id: index.toString(16),
  }));

  it('checks the final label count and ignores duplicate or already applied changes', () => {
    expect(
      resolveLabelChanges(labels, ['A', 'new', 'NEW'], ['B', 'b', 'absent']),
    ).toEqual({
      add: ['new'],
      remove: [labels[11]],
    });
    expect(() => resolveLabelChanges(labels, ['new'], ['absent'])).toThrow(
      '100 labels',
    );
  });

  it('rejects overlapping IDs before dropping no-op additions', () => {
    expect(() => resolveLabelChanges(labels, ['A'], ['a'])).toThrow(
      'same update',
    );
  });
});
