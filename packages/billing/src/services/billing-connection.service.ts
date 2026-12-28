import { PreAuthorize, Workspace } from "@nest-boot/auth";
import type { ConnectionResult, Count } from "@nest-boot/graphql-connection";
import { RequestContext } from "@nest-boot/request-context";
import { ForbiddenException, Injectable } from "@nestjs/common";

import { BillingCreditGrantConnection } from "../dtos/billing-credit-grant.connection.js";
import type { BillingCreditGrantConnectionArgs } from "../dtos/billing-credit-grant-connection.args.js";
import type { BillingCreditGrantCountArgs } from "../dtos/billing-credit-grant-count.args.js";
import { BillingCreditTransactionConnection } from "../dtos/billing-credit-transaction.connection.js";
import type { BillingCreditTransactionConnectionArgs } from "../dtos/billing-credit-transaction-connection.args.js";
import type { BillingCreditTransactionCountArgs } from "../dtos/billing-credit-transaction-count.args.js";
import { BillingOrderConnection } from "../dtos/billing-order.connection.js";
import type { BillingOrderConnectionArgs } from "../dtos/billing-order-connection.args.js";
import type { BillingOrderCountArgs } from "../dtos/billing-order-count.args.js";
import { BillingSubscriptionConnection } from "../dtos/billing-subscription.connection.js";
import type { BillingSubscriptionConnectionArgs } from "../dtos/billing-subscription-connection.args.js";
import type { BillingSubscriptionCountArgs } from "../dtos/billing-subscription-count.args.js";
import { BillingCreditGrant } from "../entities/billing-credit-grant.entity.js";
import { BillingCreditTransaction } from "../entities/billing-credit-transaction.entity.js";
import { BillingOrder } from "../entities/billing-order.entity.js";
import { BillingSubscription } from "../entities/billing-subscription.entity.js";

/**
 * CASL-authorized workspace and parent-batched (`findByParent` / `countByParent`) GraphQL connection queries
 * for billing orders, subscriptions, Credit grant buckets, and Credit ledger transactions.
 */
@Injectable()
export class BillingConnectionService {
  /**
   * Paginates billing orders belonging to the current workspace.
   * @param args - Cursor pagination and filter arguments.
   * @returns Paginated `BillingOrder` connection.
   */
  @PreAuthorize("read", BillingOrder)
  async listWorkspaceOrders(
    args: BillingOrderConnectionArgs,
  ): Promise<ConnectionResult<BillingOrder>> {
    const workspace = this.requireCurrentWorkspace();
    return await BillingOrderConnection.find(args, {
      where: { workspace: workspace.id },
    });
  }

  /**
   * Counts billing orders belonging to the current workspace.
   * @param args - Filter arguments.
   * @returns Bounded count result.
   */
  @PreAuthorize("read", BillingOrder)
  async countWorkspaceOrders(args: BillingOrderCountArgs): Promise<Count> {
    const workspace = this.requireCurrentWorkspace();
    return await BillingOrderConnection.count(args, {
      where: { workspace: workspace.id },
    });
  }

  /**
   * Paginates subscriptions belonging to the current workspace.
   * @param args - Cursor pagination and filter arguments.
   * @returns Paginated `BillingSubscription` connection.
   */
  @PreAuthorize("read", BillingSubscription)
  async listWorkspaceSubscriptions(
    args: BillingSubscriptionConnectionArgs,
  ): Promise<ConnectionResult<BillingSubscription>> {
    const workspace = this.requireCurrentWorkspace();
    return await BillingSubscriptionConnection.find(args, {
      where: { workspace: workspace.id },
    });
  }

  /**
   * Counts subscriptions belonging to the current workspace.
   * @param args - Filter arguments.
   * @returns Bounded count result.
   */
  @PreAuthorize("read", BillingSubscription)
  async countWorkspaceSubscriptions(
    args: BillingSubscriptionCountArgs,
  ): Promise<Count> {
    const workspace = this.requireCurrentWorkspace();
    return await BillingSubscriptionConnection.count(args, {
      where: { workspace: workspace.id },
    });
  }

  /**
   * Paginates Credits grant buckets belonging to the current workspace.
   * @param args - Cursor pagination and filter arguments.
   * @returns Paginated `BillingCreditGrant` connection.
   */
  @PreAuthorize("read", BillingCreditGrant)
  async listWorkspaceCreditGrants(
    args: BillingCreditGrantConnectionArgs,
  ): Promise<ConnectionResult<BillingCreditGrant>> {
    const workspace = this.requireCurrentWorkspace();
    return await BillingCreditGrantConnection.find(args, {
      where: { workspace: workspace.id },
    });
  }

  /**
   * Counts Credits grant buckets belonging to the current workspace.
   * @param args - Filter arguments.
   * @returns Bounded count result.
   */
  @PreAuthorize("read", BillingCreditGrant)
  async countWorkspaceCreditGrants(
    args: BillingCreditGrantCountArgs,
  ): Promise<Count> {
    const workspace = this.requireCurrentWorkspace();
    return await BillingCreditGrantConnection.count(args, {
      where: { workspace: workspace.id },
    });
  }

  /**
   * Paginates immutable Credits transactions belonging to the current workspace.
   * @param args - Cursor pagination and filter arguments.
   * @returns Paginated `BillingCreditTransaction` connection.
   */
  @PreAuthorize("read", BillingCreditTransaction)
  async listWorkspaceCreditTransactions(
    args: BillingCreditTransactionConnectionArgs,
  ): Promise<ConnectionResult<BillingCreditTransaction>> {
    const workspace = this.requireCurrentWorkspace();
    return await BillingCreditTransactionConnection.find(args, {
      where: { workspace: workspace.id },
    });
  }

  /**
   * Counts immutable Credits transactions belonging to the current workspace.
   * @param args - Filter arguments.
   * @returns Bounded count result.
   */
  @PreAuthorize("read", BillingCreditTransaction)
  async countWorkspaceCreditTransactions(
    args: BillingCreditTransactionCountArgs,
  ): Promise<Count> {
    const workspace = this.requireCurrentWorkspace();
    return await BillingCreditTransactionConnection.count(args, {
      where: { workspace: workspace.id },
    });
  }

  /**
   * Paginates Credit grant buckets issued by a parent `BillingOrder` (batched via `findByParent`).
   * @param order - Parent billing order.
   * @param args - Cursor pagination and filter arguments.
   * @returns Paginated `BillingCreditGrant` connection for the parent order.
   */
  @PreAuthorize("read", BillingCreditGrant)
  async listOrderCreditGrants(
    order: BillingOrder,
    args: BillingCreditGrantConnectionArgs,
  ): Promise<ConnectionResult<BillingCreditGrant>> {
    const workspace = this.requireParentWorkspace(order.workspace.id);
    return await BillingCreditGrantConnection.findByParent(
      order,
      "creditGrants",
      args,
      { where: { workspace: workspace.id } },
    );
  }

  /**
   * Counts Credit grant buckets issued by a parent `BillingOrder` (batched via `countByParent`).
   * @param order - Parent billing order.
   * @param args - Filter arguments.
   * @returns Bounded count result for the parent order.
   */
  @PreAuthorize("read", BillingCreditGrant)
  async countOrderCreditGrants(
    order: BillingOrder,
    args: BillingCreditGrantCountArgs,
  ): Promise<Count> {
    const workspace = this.requireParentWorkspace(order.workspace.id);
    return await BillingCreditGrantConnection.countByParent(
      order,
      "creditGrants",
      args,
      { where: { workspace: workspace.id } },
    );
  }

  /**
   * Paginates Credit transactions linked to a parent `BillingOrder` (batched via `findByParent`).
   * @param order - Parent billing order.
   * @param args - Cursor pagination and filter arguments.
   * @returns Paginated `BillingCreditTransaction` connection for the parent order.
   */
  @PreAuthorize("read", BillingCreditTransaction)
  async listOrderCreditTransactions(
    order: BillingOrder,
    args: BillingCreditTransactionConnectionArgs,
  ): Promise<ConnectionResult<BillingCreditTransaction>> {
    const workspace = this.requireParentWorkspace(order.workspace.id);
    return await BillingCreditTransactionConnection.findByParent(
      order,
      "creditTransactions",
      args,
      { where: { workspace: workspace.id } },
    );
  }

  /**
   * Counts Credit transactions linked to a parent `BillingOrder` (batched via `countByParent`).
   * @param order - Parent billing order.
   * @param args - Filter arguments.
   * @returns Bounded count result for the parent order.
   */
  @PreAuthorize("read", BillingCreditTransaction)
  async countOrderCreditTransactions(
    order: BillingOrder,
    args: BillingCreditTransactionCountArgs,
  ): Promise<Count> {
    const workspace = this.requireParentWorkspace(order.workspace.id);
    return await BillingCreditTransactionConnection.countByParent(
      order,
      "creditTransactions",
      args,
      { where: { workspace: workspace.id } },
    );
  }

  /**
   * Paginates recurring cycle Credit grant buckets issued by a parent `BillingSubscription` (batched via `findByParent`).
   * @param subscription - Parent billing subscription.
   * @param args - Cursor pagination and filter arguments.
   * @returns Paginated `BillingCreditGrant` connection for the parent subscription.
   */
  @PreAuthorize("read", BillingCreditGrant)
  async listSubscriptionCreditGrants(
    subscription: BillingSubscription,
    args: BillingCreditGrantConnectionArgs,
  ): Promise<ConnectionResult<BillingCreditGrant>> {
    const workspace = this.requireParentWorkspace(subscription.workspace.id);
    return await BillingCreditGrantConnection.findByParent(
      subscription,
      "creditGrants",
      args,
      { where: { workspace: workspace.id } },
    );
  }

  /**
   * Counts recurring cycle Credit grant buckets issued by a parent `BillingSubscription` (batched via `countByParent`).
   * @param subscription - Parent billing subscription.
   * @param args - Filter arguments.
   * @returns Bounded count result for the parent subscription.
   */
  @PreAuthorize("read", BillingCreditGrant)
  async countSubscriptionCreditGrants(
    subscription: BillingSubscription,
    args: BillingCreditGrantCountArgs,
  ): Promise<Count> {
    const workspace = this.requireParentWorkspace(subscription.workspace.id);
    return await BillingCreditGrantConnection.countByParent(
      subscription,
      "creditGrants",
      args,
      { where: { workspace: workspace.id } },
    );
  }

  /**
   * Paginates Credit transactions linked to a parent `BillingSubscription` (batched via `findByParent`).
   * @param subscription - Parent billing subscription.
   * @param args - Cursor pagination and filter arguments.
   * @returns Paginated `BillingCreditTransaction` connection for the parent subscription.
   */
  @PreAuthorize("read", BillingCreditTransaction)
  async listSubscriptionCreditTransactions(
    subscription: BillingSubscription,
    args: BillingCreditTransactionConnectionArgs,
  ): Promise<ConnectionResult<BillingCreditTransaction>> {
    const workspace = this.requireParentWorkspace(subscription.workspace.id);
    return await BillingCreditTransactionConnection.findByParent(
      subscription,
      "creditTransactions",
      args,
      { where: { workspace: workspace.id } },
    );
  }

  /**
   * Counts Credit transactions linked to a parent `BillingSubscription` (batched via `countByParent`).
   * @param subscription - Parent billing subscription.
   * @param args - Filter arguments.
   * @returns Bounded count result for the parent subscription.
   */
  @PreAuthorize("read", BillingCreditTransaction)
  async countSubscriptionCreditTransactions(
    subscription: BillingSubscription,
    args: BillingCreditTransactionCountArgs,
  ): Promise<Count> {
    const workspace = this.requireParentWorkspace(subscription.workspace.id);
    return await BillingCreditTransactionConnection.countByParent(
      subscription,
      "creditTransactions",
      args,
      { where: { workspace: workspace.id } },
    );
  }

  /**
   * Paginates Credit transactions referencing a parent `BillingCreditGrant` bucket (batched via `findByParent`).
   * @param grant - Parent Credit grant bucket.
   * @param args - Cursor pagination and filter arguments.
   * @returns Paginated `BillingCreditTransaction` connection for the parent grant.
   */
  @PreAuthorize("read", BillingCreditTransaction)
  async listGrantCreditTransactions(
    grant: BillingCreditGrant,
    args: BillingCreditTransactionConnectionArgs,
  ): Promise<ConnectionResult<BillingCreditTransaction>> {
    const workspace = this.requireParentWorkspace(grant.workspace.id);
    return await BillingCreditTransactionConnection.findByParent(
      grant,
      "creditTransactions",
      args,
      { where: { workspace: workspace.id } },
    );
  }

  /**
   * Counts Credit transactions referencing a parent `BillingCreditGrant` bucket (batched via `countByParent`).
   * @param grant - Parent Credit grant bucket.
   * @param args - Filter arguments.
   * @returns Bounded count result for the parent grant.
   */
  @PreAuthorize("read", BillingCreditTransaction)
  async countGrantCreditTransactions(
    grant: BillingCreditGrant,
    args: BillingCreditTransactionCountArgs,
  ): Promise<Count> {
    const workspace = this.requireParentWorkspace(grant.workspace.id);
    return await BillingCreditTransactionConnection.countByParent(
      grant,
      "creditTransactions",
      args,
      { where: { workspace: workspace.id } },
    );
  }

  private requireCurrentWorkspace(): Workspace {
    const workspace = RequestContext.current().get(Workspace);
    if (!workspace) {
      throw new ForbiddenException(
        "An authenticated workspace context is required for billing operations.",
      );
    }
    return workspace;
  }

  private requireParentWorkspace(parentWorkspaceId: string): Workspace {
    const workspace = this.requireCurrentWorkspace();
    if (parentWorkspaceId !== workspace.id) {
      throw new ForbiddenException(
        "Cross-workspace billing relation access is forbidden.",
      );
    }
    return workspace;
  }
}
