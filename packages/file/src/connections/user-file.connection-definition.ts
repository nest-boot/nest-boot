import { UserFile } from "../objects/user-file.object.js";
import { createFileConnection } from "../utils/create-file-connection.util.js";

export const userFileConnectionDefinition = createFileConnection(UserFile);
