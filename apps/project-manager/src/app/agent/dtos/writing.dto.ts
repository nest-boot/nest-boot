import { ZodField, ZodObject } from '@nest-boot/validator';

export const writingLimits = { issue: 20_000, project: 5_000 } as const;

const actions = ['POLISH', 'REWRITE', 'CONTINUE'] as const;

@ZodObject({ unknownKeys: 'strict' })
export class WritingDto {
  @ZodField((z) => z.enum(actions))
  action!: (typeof actions)[number];

  @ZodField((z) => z.string().trim().min(1))
  text!: string;
}
