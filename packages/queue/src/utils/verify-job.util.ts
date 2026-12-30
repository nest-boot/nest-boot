import { LANGUAGE, RequestContext, TIMEZONE } from "@nest-boot/request-context";
import { UnauthorizedException } from "@nestjs/common";
import { type Job, UnrecoverableError } from "bullmq";

import type { JobAuthorization } from "../interfaces/job-authorization.interface.js";
import { contexts } from "./expose-job.util.js";

/**
 * @param job - Native job after extracting its envelope.
 * @param authorization - Local job policy.
 * @param context - Execution context, omitted for history verification.
 * @returns Identity fields for history, without the permission snapshot.
 * @internal
 */
export function verifyJob(
  job: Job,
  authorization?: JobAuthorization,
  context?: RequestContext,
) {
  const envelope = contexts.get(job);
  if (envelope && context) {
    context.set(LANGUAGE, envelope.language);
    context.set(TIMEZONE, envelope.timezone);
  }
  if (!authorization && !envelope?.auth) {
    return undefined;
  }
  if (!authorization || !envelope?.auth || !job.id) {
    throw new UnrecoverableError("Job authorization mismatch");
  }
  const { auth } = envelope;
  if (context) {
    try {
      authorization.restore(job.data as Record<string, unknown>, auth, context);
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw new UnrecoverableError("Invalid job authorization");
      }
      throw error;
    }
  }
  const { userId, workspaceId, workspaceMemberId } = auth;
  return { userId, workspaceId, workspaceMemberId };
}
