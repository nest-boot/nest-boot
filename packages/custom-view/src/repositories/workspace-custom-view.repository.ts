import { EntityRepository, Repository } from "@nest-boot/database";

import { WorkspaceCustomView } from "../entities/workspace-custom-view.entity.js";
import { createVisibleViewLoader } from "../utils/create-visible-view-loader.util.js";

@Repository(WorkspaceCustomView)
export class WorkspaceCustomViewRepository extends EntityRepository<WorkspaceCustomView> {
  private readonly loadView = createVisibleViewLoader<WorkspaceCustomView>();

  /**
   * @param workspace - Selected workspace ID.
   * @param owner - Current workspace member ID.
   * @returns The visibility predicate shared by list and ID lookups.
   */
  visibleTo(workspace: string, owner: string) {
    return { workspace, $or: [{ owner }, { shared: true }] };
  }

  /**
   * Reads a visible saved view, batching concurrent reads with identical scope.
   * @param id - Validated UUID.
   * @param workspace - Selected workspace ID.
   * @param owner - Current workspace member ID.
   * @param resourceType - Restrict the result to this registered resource when supplied.
   * @returns The visible view, or null.
   */
  loadVisible(
    id: string,
    workspace: string,
    owner: string,
    resourceType?: string,
  ) {
    const em = this.getEntityManager().getContext();
    return this.loadView(em, [workspace, owner, resourceType], id, (ids) =>
      em.find(WorkspaceCustomView, {
        ...this.visibleTo(workspace, owner),
        ...(resourceType === undefined ? {} : { resourceType }),
        id: { $in: ids },
      }),
    );
  }
}
