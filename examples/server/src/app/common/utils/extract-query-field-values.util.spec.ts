import { extractQueryFieldValues } from './extract-query-field-values.util.js';

describe('extractQueryFieldValues', () => {
  const fields = new Set(['stateId', 'stateType', 'priority', 'labelId']);

  it('extracts unquoted, quoted, single-quoted, spaced, and comma-separated operands', () => {
    expect(
      extractQueryFieldValues(
        'stateType:"STARTED" rollout priority: 2,3 -labelId:\'abc\' (stateId:null)',
        fields,
      ),
    ).toEqual([
      { field: 'stateType', value: 'STARTED', quoted: true },
      { field: 'priority', value: '2', quoted: false },
      { field: 'priority', value: '3', quoted: false },
      { field: 'labelId', value: 'abc', quoted: true },
      { field: 'stateId', value: 'null', quoted: false },
    ]);
  });

  it('ignores quoted plain-text literals and non-target fields while matching search-syntax quote termination', () => {
    expect(
      extractQueryFieldValues(
        '"stateId:plain" \'priority:99\' title:"text \\" stateId:foo \\""',
        fields,
      ),
    ).toEqual([{ field: 'stateId', value: 'foo', quoted: false }]);
    expect(
      extractQueryFieldValues('title:"safe \'stateId:foo\' text"', fields),
    ).toEqual([]);
  });
});
