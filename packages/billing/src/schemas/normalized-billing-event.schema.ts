import { z } from "zod";

import { BillingSubscriptionStatus } from "../enums/billing-subscription-status.enum.js";

const stringRecordSchema = z.record(z.string(), z.string());
const unknownRecordSchema = z.record(z.string(), z.unknown());

const paymentSucceededSchema = z.object({
  kind: z.literal("payment.succeeded"),
  externalEventId: z.string().min(1),
  occurredAt: z.string().min(1),
  orderId: z.string().optional(),
  workspaceId: z.string().optional(),
  externalSessionId: z.string().optional(),
  externalPaymentId: z.string().min(1),
  externalCustomerId: z.string().optional(),
  customerEmail: z.string().optional(),
  amount: z
    .string()
    .regex(/^-?\d+$/)
    .optional(),
  taxAmount: z
    .string()
    .regex(/^-?\d+$/)
    .optional(),
  currency: z.string().optional(),
  invoiceUrl: z.string().optional(),
  metadata: stringRecordSchema,
  providerMetadata: unknownRecordSchema.optional(),
});

const paymentRefundedSchema = z.object({
  kind: z.literal("payment.refunded"),
  externalEventId: z.string().min(1),
  occurredAt: z.string().min(1),
  orderId: z.string().optional(),
  workspaceId: z.string().optional(),
  externalPaymentId: z.string().min(1),
  refundedAmount: z
    .string()
    .regex(/^-?\d+$/)
    .optional(),
  currency: z.string().optional(),
  isFullRefund: z.boolean(),
  metadata: stringRecordSchema,
  providerMetadata: unknownRecordSchema.optional(),
});

const subscriptionSnapshotSchema = z.object({
  externalSubscriptionId: z.string().min(1),
  externalCustomerId: z.string().optional(),
  customerEmail: z.string().optional(),
  externalProductId: z.string().optional(),
  status: z.enum(BillingSubscriptionStatus),
  currentPeriodStart: z.string().optional(),
  currentPeriodEnd: z.string().optional(),
  trialEndsAt: z.string().optional(),
  cancelAtPeriodEnd: z.boolean().optional(),
  canceledAt: z.string().optional(),
  endedAt: z.string().optional(),
  metadata: stringRecordSchema.optional(),
  providerMetadata: unknownRecordSchema.optional(),
});

const subscriptionUpsertedSchema = z.object({
  kind: z.literal("subscription.upserted"),
  externalEventId: z.string().min(1),
  occurredAt: z.string().min(1),
  orderId: z.string().optional(),
  workspaceId: z.string().optional(),
  subscriptionName: z.string().optional(),
  planKey: z.string().optional(),
  grantCycleCredits: z.boolean(),
  cycleKey: z.string().optional(),
  payment: z
    .object({
      externalPaymentId: z.string().optional(),
      amount: z
        .string()
        .regex(/^-?\d+$/)
        .optional(),
      taxAmount: z
        .string()
        .regex(/^-?\d+$/)
        .optional(),
      currency: z.string().optional(),
      invoiceUrl: z.string().optional(),
    })
    .optional(),
  subscription: subscriptionSnapshotSchema,
});

/** Zod schema validating normalized billing events across queue boundaries. */
export const normalizedBillingEventSchema = z.discriminatedUnion("kind", [
  paymentSucceededSchema,
  paymentRefundedSchema,
  subscriptionUpsertedSchema,
]);
