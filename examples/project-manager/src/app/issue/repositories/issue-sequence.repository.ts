import { LockMode } from '@mikro-orm/core';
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
    // eslint-disable-next-line nest-boot/database-no-raw-sql -- Increment and return the workspace counter atomically on conflict.
    const { last_number } = await this.em.execute<{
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

  /**
   * Acquires a transaction-scoped pessimistic write lock on the workspace sequence row
   * to serialize concurrent hierarchy, ordering, and relation graph mutations.
   * @param workspaceId - The current workspace ID.
   * @returns True when the workspace sequence row exists and is locked.
   */
  async lockWorkspace(workspaceId: string): Promise<boolean> {
    const sequence = await this.findOne(
      { workspace: workspaceId },
      { fields: ['id'], lockMode: LockMode.PESSIMISTIC_WRITE },
    );
    return sequence !== null;
  }
}
