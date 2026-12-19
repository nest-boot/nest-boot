import { EntityManager, LockMode } from "@mikro-orm/core";
import { authorize, Workspace, WorkspaceMember } from "@nest-boot/auth";
import { ConnectionManager } from "@nest-boot/graphql-connection";
import { RequestContext } from "@nest-boot/request-context";
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";

import type { CreateWorkspaceCustomViewInput } from "../dtos/create-workspace-custom-view.input.js";
import type { UpdateWorkspaceCustomViewInput } from "../dtos/update-workspace-custom-view.input.js";
import { WorkspaceCustomViewConnection } from "../dtos/workspace-custom-view.connection.js";
import type { WorkspaceCustomViewConnectionArgs } from "../dtos/workspace-custom-view-connection.args.js";
import type { WorkspaceCustomView } from "../entities/workspace-custom-view.entity.js";
import { WorkspaceCustomViewRepository } from "../repositories/workspace-custom-view.repository.js";
import { CustomViewRegistryService } from "./custom-view-registry.service.js";

@Injectable()
export class WorkspaceCustomViewService {
  constructor(
    private readonly em: EntityManager,
    private readonly workspaceCustomViewRepository: WorkspaceCustomViewRepository,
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

  async list(resourceType: string, args: WorkspaceCustomViewConnectionArgs) {
    this.customViewRegistryService.require("workspace", resourceType);
    const { workspace, owner } = this.membership;
    return await this.cm.find(WorkspaceCustomViewConnection, args, {
      where: {
        workspace: workspace.id,
        $or: [{ owner: owner.id }, { shared: true }],
        resourceType,
      },
    });
  }

  async get(
    id: string,
    resourceType?: string,
  ): Promise<WorkspaceCustomView | null> {
    if (resourceType !== undefined) {
      this.customViewRegistryService.require("workspace", resourceType);
    }
    const { workspace, owner } = this.membership;
    const view = await this.workspaceCustomViewRepository.load(
      this.customViewRegistryService.id(id),
    );
    if (
      view?.workspace.id !== workspace.id ||
      (!view.shared && view.owner.id !== owner.id) ||
      (resourceType !== undefined && view.resourceType !== resourceType)
    ) {
      return null;
    }
    if (resourceType === undefined) {
      this.customViewRegistryService.require("workspace", view.resourceType);
    }
    return view;
  }

  private validateShared(value = false) {
    if (typeof value !== "boolean") {
      throw new BadRequestException("Expected a boolean for shared");
    }
    return value;
  }

  async create(input: CreateWorkspaceCustomViewInput) {
    const fields = this.customViewRegistryService.fields(
      "workspace",
      input.resourceType,
      input,
    );
    return await this.em.transactional(
      async (em) => {
        const view = this.workspaceCustomViewRepository.create({
          ...this.membership,
          shared: this.validateShared(input.shared),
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

  private async lock(id: string) {
    const { workspace, owner } = this.membership;
    const view = await this.workspaceCustomViewRepository.findOne(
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
      async () => {
        const view = await this.lock(input.id);
        if (input.shared !== undefined) {
          view.shared = this.validateShared(input.shared);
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
        const view = await this.lock(id);
        em.remove(view);
        return view.id;
      },
      { clear: true },
    );
  }
}
