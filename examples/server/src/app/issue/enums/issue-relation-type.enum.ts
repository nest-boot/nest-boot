import { registerEnumType } from '@nest-boot/graphql';

export enum IssueRelationType {
  BLOCKS = 'BLOCKS',
  DUPLICATE = 'DUPLICATE',
  RELATED = 'RELATED',
}

registerEnumType(IssueRelationType, {
  name: 'IssueRelationType',
  description: 'The type of relationship between two issues.',
  valuesMap: {
    BLOCKS: {
      description:
        'Directed dependency where the source `issue` blocks progress on the target `relatedIssue`.',
    },
    DUPLICATE: {
      description:
        'Directed link marking the source `issue` as a duplicate of the canonical target `relatedIssue`, transitioning the source issue into a duplicate or canceled workflow state.',
    },
    RELATED: {
      description:
        'Symmetric non-directional link between two related issues, stored canonically by UUID order.',
    },
  },
});
