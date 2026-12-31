import {
  ChangeSetType,
  EntityManager,
  type EventSubscriber,
  type FlushEventArgs,
  ref,
} from '@mikro-orm/core';
import { Workspace } from '@nest-boot/auth';
import { Injectable } from '@nestjs/common';

import { LabelGroupType } from '@/app/common/enums/label-group-type.enum.js';

import { IssueLabel } from '../entities/issue-label.entity.js';

const typeLabels = [
  { name: 'Feature', color: '#5E69D1' },
  { name: 'Bug', color: '#EB5657' },
  { name: 'Improvement', color: '#F1CA4B' },
];

@Injectable()
export class WorkspaceIssueLabelsSubscriber implements EventSubscriber {
  constructor(em: EntityManager) {
    em.getEventManager().registerSubscriber(this);
  }

  onFlush({ em, uow }: FlushEventArgs): void {
    for (const { entity: workspace, type } of uow.getChangeSets()) {
      if (type !== ChangeSetType.CREATE || !(workspace instanceof Workspace)) {
        continue;
      }
      const parent = em.create(IssueLabel, {
        workspace,
        name: 'Type',
        color: '#4EA7FC',
        isGroup: true,
        groupType: LabelGroupType.SINGLE_SELECT,
      });
      uow.computeChangeSet(parent);
      // A reference by ID keeps the self-referencing FK in the initial insert.
      const group = ref(IssueLabel, parent.id);
      for (const label of typeLabels) {
        const child = em.create(IssueLabel, { ...label, workspace });
        child.parent = group;
        uow.computeChangeSet(child);
      }
    }
  }
}
