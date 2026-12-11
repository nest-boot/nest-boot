import { EntityRepository, Repository } from "@nest-boot/database";

import { UserCustomView } from "../entities/user-custom-view.entity.js";
import { createVisibleViewLoader } from "../utils/create-visible-view-loader.util.js";

@Repository(UserCustomView)
export class UserCustomViewRepository extends EntityRepository<UserCustomView> {
  private readonly loadView = createVisibleViewLoader<UserCustomView>();

  /**
   * Reads a visible saved view, batching concurrent reads with identical scope.
   * @param id - Validated UUID.
   * @param user - Current user ID.
   * @param resourceType - Restrict the result to this registered resource when supplied.
   * @returns The visible view, or null.
   */
  loadVisible(id: string, user: string, resourceType?: string) {
    const em = this.getEntityManager().getContext();
    return this.loadView(em, [user, resourceType], id, (ids) =>
      this.withManager(em).find({
        user,
        ...(resourceType === undefined ? {} : { resourceType }),
        id: { $in: ids },
      }),
    );
  }
}
