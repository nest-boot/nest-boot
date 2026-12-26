import { describeEnumType } from '@nest-boot/graphql';

export enum IssueEstimationType {
  NOT_USED = 'NOT_USED',
  LINEAR = 'LINEAR',
  FIBONACCI = 'FIBONACCI',
  EXPONENTIAL = 'EXPONENTIAL',
  T_SHIRT = 'T_SHIRT',
}

describeEnumType(IssueEstimationType, {
  name: 'IssueEstimationType',
  description: 'Workspace scale for estimating issue effort.',
  valuesMap: {
    NOT_USED: { description: 'Hide estimates and count issues in cycles.' },
    LINEAR: { description: 'Consecutive integer points starting at one.' },
    FIBONACCI: { description: 'Fibonacci points starting at one and two.' },
    EXPONENTIAL: { description: 'Powers of two starting at one.' },
    T_SHIRT: { description: 'T-shirt sizes stored as Fibonacci points.' },
  },
});
