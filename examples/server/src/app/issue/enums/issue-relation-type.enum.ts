import { registerEnumType } from '@nest-boot/graphql';

export enum IssueRelationType {
  BLOCKS = 'BLOCKS',
  RELATES_TO = 'RELATES_TO',
  DUPLICATE_OF = 'DUPLICATE_OF',
}

registerEnumType(IssueRelationType, { name: 'IssueRelationType' });
