import { generatePositions } from '@nest-boot/database';

/**
 * Places a newly created issue at the front with room for further inserts.
 * @param first - The first existing position, if any.
 * @returns The new issue's position.
 */
export function generateInitialIssuePosition(first?: string): string {
  if (first === undefined) {
    return generatePositions()[0];
  }
  // Six Base94 digits provide more slots below the midpoint than the issue number can use.
  // Step by one slot so successive prepends keep their keys short.
  const width = Math.max(6, first.length);
  const last = first.length - 1;
  const decreased = String.fromCharCode(first.charCodeAt(last) - 1);
  const position =
    first.slice(0, last) + decreased + '~'.repeat(width - first.length);
  return position.replace(/!+$/, '') || generatePositions(undefined, first)[0];
}
