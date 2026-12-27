import {
  type Collection,
  EntityManager,
  LockMode,
  ref,
  UniqueConstraintViolationException,
} from '@mikro-orm/core';
import { type HasWorkspace, type Workspace } from '@nest-boot/auth';
import type { EntityRepository } from '@nest-boot/database';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';

import type { LabelFieldsInput } from '../dtos/label-fields.input.js';
import { LabelGroupType } from '../enums/label-group-type.enum.js';
import type { WorkspaceLabel } from '../interfaces/workspace-label.interface.js';
import { uuidIdSchema } from '../schemas/uuid-id.schema.js';
import { getAuditActor } from '../utils/get-audit-actor.util.js';
import { requireWorkspace } from '../utils/require-workspace.util.js';
import { resolveLabelChanges } from '../utils/resolve-label-changes.util.js';

export abstract class LabelCatalogService {
  protected constructor(
    private readonly em: EntityManager,
    private readonly repository: EntityRepository<WorkspaceLabel> & {
      byName(workspace: string, name: string): Promise<WorkspaceLabel | null>;
      lockCatalog(workspace: string, shared?: boolean): Promise<void>;
      hasAssignments(
        workspace: string,
        ids: string[],
        minimum: number,
      ): Promise<boolean>;
    },
    private readonly requireUpdate: () => void,
  ) {}

  protected async createInCatalog(
    workspace: Workspace | null,
    input: LabelFieldsInput,
  ) {
    const current = requireWorkspace(workspace);
    return await this.save(async (em) => {
      await this.repository.lockCatalog(current.id);
      if (await this.repository.byName(current.id, input.name)) {
        throw new ConflictException('A label with that name already exists');
      }
      const {
        parentName,
        childIds,
        retiredAt,
        isGroup = false,
        groupType,
        ...fields
      } = input;
      let { parentId } = input;
      if (parentName) {
        if (
          parentId ||
          isGroup ||
          parentName.toLowerCase() === input.name.toLowerCase()
        ) {
          throw new BadRequestException('Invalid group location');
        }
        const found = await this.repository.byName(current.id, parentName);
        if (found) {
          parentId = found.id;
        } else {
          const group = this.newLabel(
            current.id,
            { name: parentName, color: input.color },
            true,
            LabelGroupType.SINGLE_SELECT,
          );
          em.persist(group);
          await em.flush();
          parentId = group.id;
        }
      }
      if (!isGroup && childIds) {
        throw new BadRequestException(
          'Only groups have a selection mode or children',
        );
      }
      if (isGroup && parentId) {
        throw new BadRequestException('Groups cannot be nested');
      }
      const parent = parentId
        ? await this.destination(current.id, parentId, [])
        : null;
      const mode = isGroup
        ? (groupType ??
          (childIds
            ? LabelGroupType.MULTI_SELECT
            : LabelGroupType.SINGLE_SELECT))
        : null;
      const label = this.newLabel(current.id, fields, isGroup, mode);
      label.parent = parent ? ref(parent) : null;
      label.color = input.color ?? parent?.color ?? '#4EA7FC';
      label.retiredAt = retiredAt ?? null;
      label.retiredBy = retiredAt ? getAuditActor() : null;
      em.persist(label);
      if (childIds) {
        this.requireUpdate();
        await em.flush();
        await this.moveLocked(current.id, childIds, label.id);
      }
      return label;
    });
  }

  private newLabel(
    workspace: string,
    fields: LabelFieldsInput,
    isGroup: boolean,
    groupType: LabelGroupType | null,
  ) {
    const actor = getAuditActor();
    return this.repository.create({
      workspace,
      name: fields.name,
      color: fields.color ?? '#4EA7FC',
      description: fields.description ?? null,
      isGroup,
      groupType,
      createdBy: actor,
      lastModifiedAt: new Date(),
      lastModifiedBy: actor,
    });
  }

  protected async updateInCatalog(
    workspace: Workspace | null,
    id: string,
    input: Partial<LabelFieldsInput>,
  ): Promise<WorkspaceLabel> {
    const current = requireWorkspace(workspace);
    return await this.save(async () => {
      await this.repository.lockCatalog(current.id);
      const label = await this.findForWrite(current.id, id);
      const {
        parentId,
        groupType,
        childIds,
        parentName,
        retiredAt,
        ...fields
      } = input;
      if (fields.name && fields.name !== label.name) {
        const other = await this.repository.byName(current.id, fields.name);
        if (other && other.id !== id) {
          throw new ConflictException('A label with that name already exists');
        }
      }
      const group = fields.isGroup ?? label.isGroup;
      if (parentName || (!group && childIds)) {
        throw new BadRequestException('Invalid label group details');
      }
      if (
        (group && (parentId || label.parent)) ||
        (label.isGroup && parentId)
      ) {
        throw new BadRequestException('Groups cannot be nested');
      }
      if (
        group &&
        !label.isGroup &&
        (await this.repository.hasAssignments(current.id, [id], 1))
      ) {
        throw new ConflictException('An assigned label cannot become a group');
      }
      if (
        label.isGroup &&
        !group &&
        (await this.repository.count({
          workspace: current.id,
          parent: id,
        }))
      ) {
        throw new ConflictException(
          'Move children before converting this group',
        );
      }
      if (parentId !== undefined && parentId !== label.parent?.id) {
        label.parent = parentId
          ? ref(await this.destination(current.id, parentId, [id]))
          : null;
      }
      if (
        retiredAt === null &&
        label.parent &&
        (await label.parent.loadOrFail()).retiredAt
      ) {
        throw new BadRequestException('Restore the parent group first');
      }
      if (
        group &&
        groupType !== undefined &&
        groupType !== LabelGroupType.MULTI_SELECT &&
        label.groupType === LabelGroupType.MULTI_SELECT
      ) {
        const children = await this.children(current.id, id);
        await this.assertSingle(
          current.id,
          children.map((child) => child.id),
        );
      }
      if (
        group &&
        ((fields.color !== undefined && fields.color !== label.color) ||
          retiredAt !== undefined)
      ) {
        const children = await this.children(current.id, id);
        for (const child of children) {
          if (retiredAt === undefined && child.color !== label.color) {
            continue;
          }
          if (fields.color && child.color === label.color) {
            child.color = fields.color;
          }
          if (retiredAt !== undefined) {
            child.retiredAt = retiredAt;
            child.retiredBy = retiredAt ? getAuditActor() : null;
          }
          child.lastModifiedAt = new Date();
          child.lastModifiedBy = getAuditActor();
        }
      }
      this.repository.assign(
        label,
        {
          ...fields,
          groupType: group
            ? ((groupType === undefined ? label.groupType : groupType) ??
              LabelGroupType.SINGLE_SELECT)
            : null,
          ...(retiredAt !== undefined
            ? { retiredAt, retiredBy: retiredAt ? getAuditActor() : null }
            : {}),
          lastModifiedAt: new Date(),
          lastModifiedBy: getAuditActor(),
        },
        { ignoreUndefined: true },
      );
      if (childIds) {
        await this.moveLocked(current.id, childIds, id);
      }
      return label;
    });
  }

  private async children(workspace: string, parent: string) {
    return await this.repository.find({ workspace, parent });
  }

  private async assertSingle(workspace: string, ids: string[]) {
    if (await this.repository.hasAssignments(workspace, ids, 2)) {
      throw new ConflictException(
        'Existing assignments conflict with single selection',
      );
    }
  }

  private async destination(workspace: string, id: string, incoming: string[]) {
    const group = await this.findForWrite(workspace, id);
    if (!group.isGroup || group.retiredAt) {
      throw new BadRequestException('Choose an active label group');
    }
    const children = await this.children(workspace, id);
    const ids = new Set([...children.map((child) => child.id), ...incoming]);
    if (ids.size + (incoming.length ? 0 : 1) > 250) {
      throw new BadRequestException('A group can contain at most 250 labels');
    }
    if (group.groupType === LabelGroupType.SINGLE_SELECT && incoming.length) {
      await this.assertSingle(workspace, [...ids]);
    }
    return group;
  }

  protected async moveInCatalog(
    workspace: Workspace | null,
    ids: string[],
    parentId: string | null,
  ) {
    const current = requireWorkspace(workspace);
    return await this.save(async () => {
      await this.repository.lockCatalog(current.id);
      return await this.moveLocked(current.id, ids, parentId);
    });
  }

  private async moveLocked(
    workspace: string,
    ids: string[],
    parentId: string | null,
  ) {
    if (
      !ids.length ||
      ids.length > 250 ||
      !ids.every((id) => uuidIdSchema.safeParse(id).success) ||
      (parentId !== null && !uuidIdSchema.safeParse(parentId).success)
    ) {
      throw new BadRequestException('Invalid label IDs');
    }
    const labels = await this.repository.find({
      workspace,
      id: { $in: ids },
      isGroup: false,
    });
    if (labels.length !== ids.length) {
      throw new BadRequestException('Choose distinct workspace labels');
    }
    const group = parentId
      ? await this.destination(workspace, parentId, ids)
      : null;
    for (const label of labels) {
      label.parent = group ? ref(group) : null;
      label.lastModifiedAt = new Date();
      label.lastModifiedBy = getAuditActor();
    }
    return ids;
  }

  protected async deleteInCatalog(
    workspace: Workspace | null,
    id: string,
    dissolve = false,
  ) {
    const current = requireWorkspace(workspace);
    return await this.save(async (em) => {
      await this.repository.lockCatalog(current.id);
      const label = await this.findForWrite(current.id, id);
      if (dissolve && !label.isGroup) {
        throw new BadRequestException('Only groups can be dissolved');
      }
      if (label.isGroup) {
        const children = await this.children(current.id, id);
        if (dissolve) {
          this.requireUpdate();
          if (children.length) {
            await this.moveLocked(
              current.id,
              children.map((child) => child.id),
              null,
            );
          }
        } else {
          em.remove(children);
        }
        await em.flush();
      }
      em.remove(label);
      return label.id;
    });
  }

  protected async applyChangesInCatalog(
    owner: HasWorkspace & { labels: Collection<WorkspaceLabel> },
    toAdd: string[] = [],
    toRemove: string[] = [],
  ) {
    if (!toAdd.length && !toRemove.length) {
      return;
    }

    const workspace = owner.workspace.id;
    await this.repository.lockCatalog(workspace, true);
    const existing = await owner.labels.loadItems();
    const requested = [...new Set(toAdd.map((id) => id.toLowerCase()))];
    const labels = requested.length
      ? await this.repository.find(
          {
            workspace,
            id: { $in: requested },
            isGroup: false,
            retiredAt: null,
          },
          { populate: ['parent'], refresh: true },
        )
      : [];
    if (
      labels.length !== requested.length ||
      labels.some((l) => l.parent?.$.retiredAt)
    ) {
      throw new BadRequestException('A label is unavailable in this workspace');
    }
    const singles = new Set<string>();
    for (const label of labels) {
      if (label.parent?.$.groupType !== LabelGroupType.SINGLE_SELECT) {
        continue;
      }
      if (singles.has(label.parent.id)) {
        throw new BadRequestException(
          'Select only one label per single-select group',
        );
      }
      singles.add(label.parent.id);
    }
    const replaced = existing.filter(
      (label) =>
        label.parent &&
        singles.has(label.parent.id) &&
        !requested.includes(label.id),
    );
    const { add, remove } = resolveLabelChanges(existing, requested, [
      ...toRemove,
      ...replaced.map((label) => label.id),
    ]);
    owner.labels.remove(remove);
    owner.labels.add(labels.filter((label) => add.includes(label.id)));
  }

  private async findForWrite(workspaceId: string, id: string) {
    const label = await this.repository.findOne(
      { id, workspace: workspaceId },
      { lockMode: LockMode.PESSIMISTIC_WRITE },
    );
    if (!label) {
      throw new NotFoundException('Label not found');
    }
    return label;
  }

  private async save<T>(
    write: (em: EntityManager) => T | Promise<T>,
  ): Promise<T> {
    try {
      return await this.em.transactional(write);
    } catch (error) {
      if (error instanceof UniqueConstraintViolationException) {
        throw new ConflictException('A label with that name already exists');
      }
      throw error;
    }
  }
}
