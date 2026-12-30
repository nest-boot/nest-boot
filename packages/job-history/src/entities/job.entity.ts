import { BigIntType, type Opt, t } from "@mikro-orm/core";
import {
  Entity,
  Enum,
  Index,
  Property,
  Unique,
} from "@mikro-orm/decorators/legacy";
import { BaseEntity } from "@nest-boot/database";
import { Field, Float, HideField, ID, ObjectType } from "@nest-boot/graphql";
import type { JobHeaders, JobProgress } from "@nest-boot/queue";

import { JobStatus } from "../enums/job-status.enum.js";

/** Database history synchronized from Redis QueueEvents by the Job worker. */
@ObjectType({
  description:
    "A persisted background job record synchronized from BullMQ queue events.",
})
@Entity()
@Unique({ properties: ["queue", "jobId"] })
@Index({
  name: "job_auth_user_created_id",
  columns: [
    { name: "headers.auth.userId" },
    { name: "createdAt" },
    { name: "id" },
  ],
})
@Index({
  name: "job_auth_workspace_created_id",
  columns: [
    { name: "headers.auth.workspaceId" },
    { name: "createdAt" },
    { name: "id" },
  ],
})
@Index({
  name: "job_system_created_id",
  properties: ["createdAt", "id"],
  where: `"headers"->'auth'->>'userId' is null and "headers"->'auth'->>'workspaceId' is null`,
})
export class Job extends BaseEntity {
  /** Application-generated ID, stable across synchronization events. */
  @Field(() => ID, {
    description:
      "The job record's unique identifier, stable across queue synchronization events.",
  })
  declare id: Opt<string>;

  /** Queue name of the source Redis job. */
  @Property({ type: t.text })
  @Field(() => String, {
    description: "Name of the BullMQ queue that owns this job.",
  })
  queue!: string;

  /** Original BullMQ identifier, unique within its queue. */
  @Property({ type: t.text })
  @HideField()
  jobId!: string;

  @Property({ type: t.text })
  @Field(() => String, {
    description: "Handler name identifying the type of job within its queue.",
  })
  name!: string;

  /** The source job may be gone before the first queue event is read. */
  @Property({ type: t.json, nullable: true })
  @HideField()
  payload!: Record<string, unknown> | null;

  @Property({ type: t.json, nullable: true })
  @HideField()
  headers!: JobHeaders | null;

  @Enum({ items: () => JobStatus })
  @Field(() => JobStatus, {
    description: "Current synchronized lifecycle status of the job.",
  })
  status!: JobStatus;

  // eslint-disable-next-line nest-boot/graphql-field-config-from-types -- Persist arbitrary progress but expose only numeric values via the resolver.
  @Property({ type: t.json, nullable: true })
  @Field(() => Float, {
    nullable: true,
    description:
      "Finite numeric progress reported by the job worker, or null when unset or non-numeric.",
  })
  progress!: JobProgress | null;

  @Property({ type: t.json, nullable: true })
  @HideField()
  returnValue!: unknown;

  @Property({ type: t.text, nullable: true })
  @HideField()
  failedReason!: string | null;

  @Field(() => Date, {
    description: "When the job record was created, in UTC.",
  })
  declare createdAt: Opt<Date>;

  @Property({ type: t.datetime, length: 3, nullable: true })
  @Field(() => Date, {
    nullable: true,
    description:
      "When a worker started processing the job, in UTC. Null before execution starts.",
  })
  startedAt!: Date | null;

  @Property({ type: t.datetime, length: 3, nullable: true })
  @Field(() => Date, {
    nullable: true,
    description:
      "When the job finished (completed or failed), in UTC. Null while still pending or active.",
  })
  finishedAt!: Date | null;

  /** Millisecond component of the latest applied Redis Stream ID. */
  @Property({ type: new BigIntType("bigint"), default: 0 })
  @HideField()
  lastEventMs!: bigint;

  /** Sequence component of the latest applied Redis Stream ID. */
  @Property({ type: new BigIntType("bigint"), default: 0 })
  @HideField()
  lastEventSeq!: bigint;
}
