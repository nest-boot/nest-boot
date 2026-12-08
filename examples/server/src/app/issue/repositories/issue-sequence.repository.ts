import { EntityRepository, Repository } from '@nest-boot/database';
import { v7 as uuidv7 } from 'uuid';

import { IssueSequence } from '../entities/issue-sequence.entity.js';

@Repository(IssueSequence)
export class IssueSequenceRepository extends EntityRepository<IssueSequence> {
  /**
   * Atomically increments and returns the next sequential issue number for a workspace.
   * @param workspaceId - The current workspace ID.
   * @returns The allocated issue number.
   */
  async nextNumber(workspaceId: string): Promise<number> {
    const { last_number } = await this.getEntityManager().execute<{
      last_number: number;
    }>(
      `insert into issue_sequence (id, workspace_id, last_number)
       values (?, ?, 1)
       on conflict (workspace_id) do update
       set last_number = issue_sequence.last_number + 1
       returning last_number`,
      [uuidv7(), workspaceId],
      'get',
    );
    return last_number;
  }
}
