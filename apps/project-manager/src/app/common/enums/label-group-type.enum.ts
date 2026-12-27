import { describeEnumType } from '@nest-boot/graphql';

export enum LabelGroupType {
  SINGLE_SELECT = 'SINGLE_SELECT',
  MULTI_SELECT = 'MULTI_SELECT',
}

describeEnumType(LabelGroupType, {
  name: 'LabelGroupType',
  description: 'How many labels from this group can be assigned together.',
  valuesMap: {
    SINGLE_SELECT: {
      description: 'Choosing a label replaces the previous selection.',
    },
    MULTI_SELECT: { description: 'Allow multiple labels from this group.' },
  },
});
