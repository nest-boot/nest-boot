import { Field, ID, InputType } from '@nest-boot/graphql';
import { ZodField } from '@nest-boot/validator';

import { LabelGroupType } from '../enums/label-group-type.enum.js';
import { uuidIdSchema } from '../schemas/uuid-id.schema.js';

@InputType({
  isAbstract: true,
})
export abstract class LabelFieldsInput {
  @Field(() => String, {
    description:
      'The label name, trimmed and between 1 and 80 characters, unique within this workspace.',
  })
  @ZodField((z) =>
    z
      .string()
      .trim()
      .min(1)
      .max(80)
      .regex(/^(?!.*\p{Extended_Pictographic})/u),
  )
  name!: string;

  @Field(() => Boolean, {
    nullable: true,
    description: 'Create a group instead of an assignable label.',
  })
  @ZodField((z) => z.boolean().optional())
  isGroup?: boolean;

  @Field(() => ID, {
    nullable: true,
    description:
      'Containing group ID. Null moves the label to the workspace root.',
  })
  @ZodField(uuidIdSchema.nullish())
  parentId?: string | null;

  @Field(() => LabelGroupType, {
    nullable: true,
    description:
      'Group selection mode. Defaults to SINGLE_SELECT for new groups.',
  })
  @ZodField((z) => z.enum(LabelGroupType).nullish())
  groupType?: LabelGroupType | null;

  @Field(() => Date, {
    nullable: true,
    description: 'Archive time. Pass null to restore this label.',
  })
  @ZodField((z) => z.coerce.date().nullish())
  retiredAt?: Date | null;

  @Field(() => [ID], {
    nullable: true,
    description:
      'Move existing labels into this group atomically. New groups created from labels default to MULTI_SELECT.',
  })
  @ZodField((z) => z.array(uuidIdSchema).min(1).max(250).optional())
  childIds?: string[];

  @Field(() => String, {
    nullable: true,
    description: 'Find or create a root group by name when creating a child.',
  })
  @ZodField((z) =>
    z
      .string()
      .trim()
      .min(1)
      .max(80)
      .regex(/^(?!.*\p{Extended_Pictographic})/u)
      .optional(),
  )
  parentName?: string;

  @Field(() => String, {
    nullable: true,
    description:
      'Optional color inherited from the parent or #4EA7FC. Specify a 6-digit hexadecimal CSS color, such as `#EB5757`.',
  })
  @ZodField((z) =>
    z
      .string()
      .regex(/^#[a-f0-9]{6}$/i)
      .optional(),
  )
  color?: string;

  @Field(() => String, {
    nullable: true,
    description:
      'Optional description of the label’s purpose, up to 255 characters. Pass null to clear.',
  })
  @ZodField((z) => z.string().max(255).nullable().optional())
  description?: string | null;
}
