import { ArgsType } from '@nest-boot/graphql';

import { issueConnectionDefinition } from '../connections/issue.connection-definition.js';

@ArgsType()
export class IssueBulkArgs extends issueConnectionDefinition.BulkArgs {}
