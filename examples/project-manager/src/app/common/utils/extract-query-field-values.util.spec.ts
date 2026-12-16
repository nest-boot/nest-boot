import { extractQueryFieldValues } from './extract-query-field-values.util.js';

describe('extractQueryFieldValues', () => {
  const fields = new Set(['statusId', 'statusType', 'priority', 'labelId']);

  it('extracts unquoted, quoted, single-quoted, spaced, and comma-separated operands', () => {
    expect(
      extractQueryFieldValues(
        'statusType:"STARTED" rollout priority: 2,3 -labelId:\'abc\' (statusId:null)',
        fields,
      ),
    ).toEqual([
      { field: 'statusType', value: 'STARTED', quoted: true },
      { field: 'priority', value: '2', quoted: false },
      { field: 'priority', value: '3', quoted: false },
      { field: 'labelId', value: 'abc', quoted: true },
      { field: 'statusId', value: 'null', quoted: false },
    ]);
  });

  it('ignores quoted plain-text literals and non-target fields while matching search-syntax quote termination', () => {
    expect(
      extractQueryFieldValues(
        '"statusId:plain" \'priority:99\' title:"text \\" statusId:foo \\""',
        fields,
      ),
    ).toEqual([{ field: 'statusId', value: 'foo', quoted: false }]);
    expect(
      extractQueryFieldValues('title:"safe \'statusId:foo\' text"', fields),
    ).toEqual([]);
  });
});
