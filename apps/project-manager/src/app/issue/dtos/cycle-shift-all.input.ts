import { Field, ID, InputType, Int } from '@nest-boot/graphql';
import { ZodField } from '@nest-boot/validator';

import { uuidIdSchema } from '@/app/common/schemas/uuid-id.schema.js';

@InputType({
  description:
    'Move a future cycle and every subsequent cycle by the same number of local days.',
})
export class CycleShiftAllInput {
  @Field(() => ID, { description: 'First future cycle to move.' })
  @ZodField(uuidIdSchema)
  id!: string;

  @Field(() => Int, { description: 'Signed number of days, from -365 to 365.' })
  @ZodField((z) => z.number().int().min(-365).max(365))
  daysToShift!: number;
}
