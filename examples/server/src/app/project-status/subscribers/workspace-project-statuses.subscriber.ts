import {
  ChangeSetType,
  EntityManager,
  type EventSubscriber,
  type FlushEventArgs,
} from '@mikro-orm/core';
import { Workspace } from '@nest-boot/auth';
import { generatePositions } from '@nest-boot/database';
import { Injectable } from '@nestjs/common';

import { ProjectStatus } from '../entities/project-status.entity.js';
import { ProjectStatusType } from '../enums/project-status-type.enum.js';

const defaultStatuses = [
  { name: 'Backlog', type: ProjectStatusType.BACKLOG, color: '#64748b' },
  { name: 'Planned', type: ProjectStatusType.PLANNED, color: '#6366f1' },
  { name: 'In progress', type: ProjectStatusType.STARTED, color: '#eab308' },
  { name: 'Completed', type: ProjectStatusType.COMPLETED, color: '#22c55e' },
  { name: 'Canceled', type: ProjectStatusType.CANCELED, color: '#94a3b8' },
];
const positions = generatePositions(
  undefined,
  undefined,
  defaultStatuses.length,
);

@Injectable()
export class WorkspaceProjectStatusesSubscriber implements EventSubscriber {
  constructor(em: EntityManager) {
    em.getEventManager().registerSubscriber(this);
  }

  onFlush({ em, uow }: FlushEventArgs): void {
    for (const { entity, type } of uow.getChangeSets()) {
      if (type !== ChangeSetType.CREATE || !(entity instanceof Workspace)) {
        continue;
      }
      for (const [index, status] of defaultStatuses.entries()) {
        uow.computeChangeSet(
          em.create(ProjectStatus, {
            ...status,
            workspace: entity,
            position: positions[index],
          }),
        );
      }
    }
  }
}
