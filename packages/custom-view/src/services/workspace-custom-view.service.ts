import { EntityManager, LockMode } from "@mikro-orm/core";
import { authorize, Workspace, WorkspaceMember } from "@nest-boot/auth";
import { ConnectionManager } from "@nest-boot/graphql-connection";
import { RequestContext } from "@nest-boot/request-context";
import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";

import type { CreateWorkspaceCustomViewInput } from "../dtos/create-workspace-custom-view.input.js";
import type { UpdateWorkspaceCustomViewInput } from "../dtos/update-workspace-custom-view.input.js";
import { WorkspaceCustomViewConnection } from "../dtos/workspace-custom-view.connection.js";
import type { WorkspaceCustomViewConnectionArgs } from "../dtos/workspace-custom-view-connection.args.js";
import { WorkspaceCustomView } from "../entities/workspace-custom-view.entity.js";
import { CustomViewRegistryService } from "./custom-view-registry.service.js";

@Injectable()
export class WorkspaceCustomViewService {
  constructor(
    private readonly em: EntityManager,
    private readonly cm: ConnectionManager,
    private readonly customViewRegistryService: CustomViewRegistryService,
  ) {}
  private get membership() {
    const workspace =
      RequestContext.isActive() && RequestContext.get(Workspace);
    const owner =
      RequestContext.isActive() && RequestContext.get(WorkspaceMember);
    if (!workspace || !owner || owner.workspace.id !== workspace.id) {
      throw new ForbiddenException(
        "An active workspace membership is required",
      );
    }
    return { workspace, owner };
  }

  private visible() {
    const { workspace, owner } = this.membership;
    return {
      workspace: workspace.id,
      $or: [{ owner: owner.id }, { shared: true }],
    };
  }

  async list(resourceType: string, args: WorkspaceCustomViewConnectionArgs) {
    this.customViewRegistryService.require("workspace", resourceType);
    return await this.cm.find(WorkspaceCustomViewConnection, args, {
      where: { ...this.visible(), resourceType },
    });
  }

  async get(id: string, resourceType?: string) {
    if (resourceType !== undefined) {
      this.customViewRegistryService.require("workspace", resourceType);
    }
    const view = await this.em.findOne(WorkspaceCustomView, {
      ...this.visible(),
      ...(resourceType === undefined ? {} : { resourceType }),
      id: this.customViewRegistryService.id(id),
    });
    if (view && resourceType === undefined) {
      this.customViewRegistryService.require("workspace", view.resourceType);
    }
    return view;
  }

  async create(input: CreateWorkspaceCustomViewInput) {
    const fields = this.customViewRegistryService.fields(
      "workspace",
      input.resourceType,
      input,
    );
    return await this.em.transactional(
      async (em) => {
        const view = em.create(WorkspaceCustomView, {
          ...this.membership,
          shared: this.customViewRegistryService.shared(input.shared),
          resourceType: input.resourceType,
          ...fields,
        });
        if (view.shared) {
          authorize("share", view);
        }
        await em.persist(view).flush();
        return view;
      },
      { clear: true },
    );
  }

  private async lock(id: string, em: EntityManager) {
    const { workspace, owner } = this.membership;
    const view = await em.findOne(
      WorkspaceCustomView,
      {
        workspace: workspace.id,
        owner: owner.id,
        id: this.customViewRegistryService.id(id),
      },
      { lockMode: LockMode.PESSIMISTIC_WRITE },
    );
    if (!view) {
      throw new NotFoundException("Custom view not found");
    }
    this.customViewRegistryService.require("workspace", view.resourceType);
    if (view.shared) {
      authorize("share", view);
    }
    return view;
  }

  async update(input: UpdateWorkspaceCustomViewInput) {
    return await this.em.transactional(
      async (em) => {
        const view = await this.lock(input.id, em);
        if (input.shared !== undefined) {
          view.shared = this.customViewRegistryService.shared(input.shared);
        }
        this.customViewRegistryService.updateFields("workspace", view, input);
        if (view.shared) {
          authorize("share", view);
        }
        return view;
      },
      { clear: true },
    );
  }

  async delete(id: string) {
    return await this.em.transactional(
      async (em) => {
        const view = await this.lock(id, em);
        em.remove(view);
        return view.id;
      },
      { clear: true },
    );
  }
}
