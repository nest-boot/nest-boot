import { registerEnumType } from '@nest-boot/graphql';

export enum CreateIssueRelationType {
  BLOCKS = 'BLOCKS',
  BLOCKED_BY = 'BLOCKED_BY',
  RELATES_TO = 'RELATES_TO',
  DUPLICATE_OF = 'DUPLICATE_OF',
}

registerEnumType(CreateIssueRelationType, {
  name: 'CreateIssueRelationType',
});
