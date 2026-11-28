import { ObjectType } from '@nest-boot/graphql';

import { fileConnectionDefinition } from '../connections/file.connection-definition.js';

@ObjectType()
export class FileConnection extends fileConnectionDefinition.Connection {}
