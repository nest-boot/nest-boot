import { EntityRepository, Repository } from "@nest-boot/database";

import { File } from "../entities/file.entity.js";

@Repository(File, { autoLoadEntity: false })
export class FileRepository extends EntityRepository<File> {}
