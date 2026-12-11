import { EntityRepository, Repository } from "@nest-boot/database";

import { Session } from "../entities/session.entity.js";

@Repository(Session)
export class SessionRepository extends EntityRepository<Session> {}
