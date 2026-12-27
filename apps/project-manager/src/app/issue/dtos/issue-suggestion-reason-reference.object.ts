import { Field, ID, ObjectType } from '@nest-boot/graphql';

import { IssueSuggestionReferenceType } from '../enums/issue-suggestion-reference-type.enum.js';

@ObjectType({ description: 'A readable resource cited as evidence.' })
export class IssueSuggestionReasonReference {
  @Field(() => IssueSuggestionReferenceType, {
    description: 'Kind of cited resource.',
  })
  type!: IssueSuggestionReferenceType;

  @Field(() => ID, { description: 'ID of the cited resource.' })
  id!: string;

  @Field(() => String, {
    nullable: true,
    description: 'Current display label.',
  })
  label!: string | null;

  @Field(() => String, {
    nullable: true,
    description: 'Current issue title, when applicable.',
  })
  title!: string | null;
}
