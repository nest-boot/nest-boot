import {
  ChangeSetType,
  EntityManager,
  type EventSubscriber,
  type FlushEventArgs,
} from '@mikro-orm/core';
import { Workspace } from '@nest-boot/auth';
import { generatePositions } from '@nest-boot/database';
import { Injectable } from '@nestjs/common';

import { IssueStatus } from '../entities/issue-status.entity.js';
import { IssueStatusType } from '../enums/issue-status-type.enum.js';

const defaultStatuses = [
  { name: 'Backlog', type: IssueStatusType.BACKLOG },
  { name: 'Todo', type: IssueStatusType.UNSTARTED },
  { name: 'In progress', type: IssueStatusType.STARTED },
  { name: 'Done', type: IssueStatusType.COMPLETED },
  { name: 'Canceled', type: IssueStatusType.CANCELED },
  { name: 'Duplicate', type: IssueStatusType.DUPLICATE },
];
const defaultPositions = generatePositions(
  undefined,
  undefined,
  defaultStatuses.length,
);

@Injectable()
export class WorkspaceIssueStatusesSubscriber implements EventSubscriber {
  constructor(em: EntityManager) {
    em.getEventManager().registerSubscriber(this);
  }

  onFlush({ em, uow }: FlushEventArgs): void {
    for (const { entity, type } of uow.getChangeSets()) {
      if (type !== ChangeSetType.CREATE || !(entity instanceof Workspace)) {
        continue;
      }
      for (const [index, status] of defaultStatuses.entries()) {
        const issueStatus = em.create(IssueStatus, {
          ...status,
          workspace: entity,
          position: defaultPositions[index],
        });
        uow.computeChangeSet(issueStatus);
      }
    }
  }
}
