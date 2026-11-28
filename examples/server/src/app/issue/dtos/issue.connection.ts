import { ObjectType } from '@nest-boot/graphql';

import { issueConnectionDefinition } from '../connections/issue.connection-definition.js';

@ObjectType()
export class IssueConnection extends issueConnectionDefinition.Connection {}
