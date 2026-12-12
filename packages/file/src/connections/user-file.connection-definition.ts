import { UserFile } from "../entities/user-file.entity.js";
import { createFileConnection } from "../utils/create-file-connection.util.js";

export const userFileConnectionDefinition = createFileConnection(UserFile);
