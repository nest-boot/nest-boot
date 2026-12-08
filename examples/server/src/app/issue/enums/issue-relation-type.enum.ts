import { registerEnumType } from '@nest-boot/graphql';

export enum IssueRelationType {
  BLOCKS = 'BLOCKS',
  DUPLICATE = 'DUPLICATE',
  RELATED = 'RELATED',
}

registerEnumType(IssueRelationType, { name: 'IssueRelationType' });
