import { EntityRepository, Repository } from "@nest-boot/database";

import { User } from "../entities/user.entity.js";

@Repository(User)
export class UserRepository extends EntityRepository<User> {}
