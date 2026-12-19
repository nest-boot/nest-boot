import { EntityRepository, Repository } from "@nest-boot/database";

import { UserCustomView } from "../entities/user-custom-view.entity.js";

@Repository(UserCustomView)
export class UserCustomViewRepository extends EntityRepository<UserCustomView> {}
