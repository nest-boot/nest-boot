import { resolveLabelChanges } from './resolve-label-changes.util.js';

describe('resolveLabelChanges', () => {
  const links = Array.from({ length: 100 }, (_, index) => ({
    label: { id: index.toString(16) },
  }));

  it('checks the final label count and ignores duplicate or already applied changes', () => {
    expect(
      resolveLabelChanges(links, ['A', 'new', 'NEW'], ['B', 'b', 'absent']),
    ).toEqual({
      add: ['new'],
      remove: [links[11]],
    });
    expect(() => resolveLabelChanges(links, ['new'], ['absent'])).toThrow(
      '100 labels',
    );
  });

  it('rejects overlapping IDs before dropping no-op additions', () => {
    expect(() => resolveLabelChanges(links, ['A'], ['a'])).toThrow(
      'same update',
    );
  });
});
