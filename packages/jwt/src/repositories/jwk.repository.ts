import { EntityRepository, Repository } from "@nest-boot/database";

import { Jwk } from "../entities/jwk.entity.js";

@Repository(Jwk)
export class JwkRepository extends EntityRepository<Jwk> {}
