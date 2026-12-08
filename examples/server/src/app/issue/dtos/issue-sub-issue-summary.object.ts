import { Field, Int, ObjectType } from '@nest-boot/graphql';

@ObjectType()
export class IssueSubIssueSummary {
  @Field(() => Int)
  total!: number;

  @Field(() => Int)
  completed!: number;

  @Field(() => Int)
  started!: number;

  @Field(() => Int)
  unstarted!: number;

  @Field(() => Int)
  canceled!: number;
}
