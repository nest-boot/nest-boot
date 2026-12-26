import { IssueEstimationType } from '../enums/issue-estimation-type.enum.js';
import { estimationScale } from './estimation-scale.util.js';
import { nearestEstimate } from './nearest-estimate.util.js';

describe('Workspace scale boundaries', () => {
  it.each([
    [IssueEstimationType.NOT_USED, false, 11, 11],
    [IssueEstimationType.LINEAR, false, 6, 5],
    [IssueEstimationType.LINEAR, true, 64, 7],
    [IssueEstimationType.FIBONACCI, false, 4, 5],
    [IssueEstimationType.FIBONACCI, false, 6, 5],
    [IssueEstimationType.FIBONACCI, false, 7, 8],
    [IssueEstimationType.FIBONACCI, true, 10, 8],
    [IssueEstimationType.FIBONACCI, true, 11, 13],
    [IssueEstimationType.FIBONACCI, true, 17, 21],
    [IssueEstimationType.T_SHIRT, true, 16, 13],
    [IssueEstimationType.T_SHIRT, true, 64, 21],
    [IssueEstimationType.EXPONENTIAL, false, 3, 4],
    [IssueEstimationType.EXPONENTIAL, false, 12, 16],
    [IssueEstimationType.EXPONENTIAL, true, 24, 32],
    [IssueEstimationType.EXPONENTIAL, true, 47, 32],
    [IssueEstimationType.EXPONENTIAL, true, 48, 64],
  ] as const)(
    '%s extended=%s maps %i to %i',
    (type, extended, value, expected) => {
      expect(
        nearestEstimate(value, estimationScale(type, extended, false)),
      ).toBe(expected);
    },
  );
});
