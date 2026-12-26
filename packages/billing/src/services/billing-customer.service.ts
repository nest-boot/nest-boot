import { EntityManager } from "@mikro-orm/core";
import { Injectable } from "@nestjs/common";

import { BillingCustomer } from "../entities/billing-customer.entity.js";
import { BillingCustomerRepository } from "../repositories/billing-customer.repository.js";

/**
 * Maintains workspace-to-provider `BillingCustomer` mappings across billing drivers.
 */
@Injectable()
export class BillingCustomerService {
  /**
   * Creates a BillingCustomerService instance.
   * @param em - Contextual MikroORM EntityManager.
   * @param billingCustomerRepository - Repository for `BillingCustomer`.
   */
  constructor(
    private readonly em: EntityManager,
    private readonly billingCustomerRepository: BillingCustomerRepository,
  ) {}

  /**
   * Finds the existing `BillingCustomer` record for a workspace on a specific driver.
   * @param workspaceId - Workspace UUIDv7 identifier.
   * @param driver - Billing driver identifier.
   * @returns Matching `BillingCustomer` or `null`.
   */
  async findByWorkspaceAndDriver(
    workspaceId: string,
    driver: string,
  ): Promise<BillingCustomer | null> {
    return await this.billingCustomerRepository.findOne({
      workspace: workspaceId,
      driver,
    });
  }

  /**
   * Finds a `BillingCustomer` record by driver and remote customer identifier.
   * @param driver - Billing driver identifier.
   * @param externalCustomerId - Remote provider customer identifier.
   * @returns Matching `BillingCustomer` or `null`.
   */
  async findByExternalCustomerId(
    driver: string,
    externalCustomerId: string,
  ): Promise<BillingCustomer | null> {
    return await this.billingCustomerRepository.findOne({
      driver,
      externalCustomerId,
    });
  }

  /**
   * Creates or updates the `BillingCustomer` mapping for a workspace and driver.
   * @param params - Workspace, driver, external customer ID, and optional email/metadata.
   * @param params.workspaceId - Workspace UUIDv7 identifier.
   * @param params.driver - Billing driver identifier.
   * @param params.externalCustomerId - Remote customer identifier.
   * @param params.email - Optional billing email address.
   * @param params.providerMetadata - Optional driver metadata merged onto the mapping.
   * @returns Upserted `BillingCustomer` entity.
   */
  async upsertCustomer(params: {
    workspaceId: string;
    driver: string;
    externalCustomerId: string;
    email?: string | null;
    providerMetadata?: Record<string, unknown>;
  }): Promise<BillingCustomer> {
    const existing =
      (await this.findByWorkspaceAndDriver(
        params.workspaceId,
        params.driver,
      )) ??
      (await this.findByExternalCustomerId(
        params.driver,
        params.externalCustomerId,
      ));

    if (existing) {
      existing.externalCustomerId = params.externalCustomerId;
      if (params.email) {
        existing.email = params.email;
      }
      if (params.providerMetadata) {
        existing.providerMetadata = {
          ...existing.providerMetadata,
          ...params.providerMetadata,
        };
      }
      await this.em.flush();
      return existing;
    }

    const created = this.billingCustomerRepository.create({
      workspace: params.workspaceId,
      driver: params.driver,
      externalCustomerId: params.externalCustomerId,
      email: params.email ?? null,
      providerMetadata: params.providerMetadata ?? {},
    });
    this.em.persist(created);
    await this.em.flush();
    return created;
  }
}
