import { EntityRepository, Repository } from "@nest-boot/database";

import { Job } from "../entities/job.entity.js";

@Repository(Job)
export class JobRepository extends EntityRepository<Job> {}
