import { EntityRepository, Repository } from "@nest-boot/database";

import { UserFile } from "../entities/user-file.entity.js";

@Repository(UserFile, { autoLoadEntity: false })
export class UserFileRepository extends EntityRepository<UserFile> {}
