import { IssueEstimationType } from '../enums/issue-estimation-type.enum.js';

const fibonacci = [1, 2, 3, 5, 8, 13, 21];
const scales = {
  [IssueEstimationType.NOT_USED]: [],
  [IssueEstimationType.LINEAR]: [1, 2, 3, 4, 5, 6, 7],
  [IssueEstimationType.FIBONACCI]: fibonacci,
  [IssueEstimationType.EXPONENTIAL]: [1, 2, 4, 8, 16, 32, 64],
  [IssueEstimationType.T_SHIRT]: fibonacci,
};

/**
 * Builds the workspace choices for the editor and server normalization.
 * @param type - Workspace estimation system.
 * @param extended - Include the two larger levels.
 * @param allowZero - Include a distinct zero-point choice.
 * @returns Ordered levels or an empty list for disabled estimates.
 */
export function estimationScale(
  type: IssueEstimationType,
  extended: boolean,
  allowZero: boolean,
) {
  const levels = scales[type].slice(0, extended ? 7 : 5);
  if (allowZero && levels.length) {
    levels.unshift(0);
  }
  return levels;
}
