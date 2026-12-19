import { EntityManager, LockMode } from "@mikro-orm/core";
import { User } from "@nest-boot/auth";
import { ConnectionManager } from "@nest-boot/graphql-connection";
import { RequestContext } from "@nest-boot/request-context";
import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";

import type { CreateUserCustomViewInput } from "../dtos/create-user-custom-view.input.js";
import type { UpdateUserCustomViewInput } from "../dtos/update-user-custom-view.input.js";
import { UserCustomViewConnection } from "../dtos/user-custom-view.connection.js";
import type { UserCustomViewConnectionArgs } from "../dtos/user-custom-view-connection.args.js";
import type { UserCustomView } from "../entities/user-custom-view.entity.js";
import { UserCustomViewRepository } from "../repositories/user-custom-view.repository.js";
import { CustomViewRegistryService } from "./custom-view-registry.service.js";

@Injectable()
export class UserCustomViewService {
  constructor(
    private readonly em: EntityManager,
    private readonly userCustomViewRepository: UserCustomViewRepository,
    private readonly cm: ConnectionManager,
    private readonly customViewRegistryService: CustomViewRegistryService,
  ) {}
  private get user() {
    const user = RequestContext.isActive() && RequestContext.get(User);
    if (!user) {
      throw new ForbiddenException("A user identity is required");
    }
    return user;
  }

  async list(resourceType: string, args: UserCustomViewConnectionArgs) {
    this.customViewRegistryService.require("user", resourceType);
    return await this.cm.find(UserCustomViewConnection, args, {
      where: { user: this.user.id, resourceType },
    });
  }

  async get(id: string, resourceType?: string): Promise<UserCustomView | null> {
    if (resourceType !== undefined) {
      this.customViewRegistryService.require("user", resourceType);
    }
    const user = this.user;
    const view = await this.userCustomViewRepository.load(
      this.customViewRegistryService.id(id),
    );
    if (
      view?.user.id !== user.id ||
      (resourceType !== undefined && view.resourceType !== resourceType)
    ) {
      return null;
    }
    if (resourceType === undefined) {
      this.customViewRegistryService.require("user", view.resourceType);
    }
    return view;
  }

  async create(input: CreateUserCustomViewInput) {
    const fields = this.customViewRegistryService.fields(
      "user",
      input.resourceType,
      input,
    );
    return await this.em.transactional(
      async (em) => {
        const view = this.userCustomViewRepository.create({
          user: this.user,
          resourceType: input.resourceType,
          ...fields,
        });

        await em.persist(view).flush();
        return view;
      },
      { clear: true },
    );
  }

  private async lock(id: string) {
    const view = await this.userCustomViewRepository.findOne(
      { user: this.user.id, id: this.customViewRegistryService.id(id) },
      { lockMode: LockMode.PESSIMISTIC_WRITE },
    );
    if (!view) {
      throw new NotFoundException("Custom view not found");
    }
    this.customViewRegistryService.require("user", view.resourceType);

    return view;
  }

  async update(input: UpdateUserCustomViewInput) {
    return await this.em.transactional(
      async () => {
        const view = await this.lock(input.id);

        this.customViewRegistryService.updateFields("user", view, input);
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
