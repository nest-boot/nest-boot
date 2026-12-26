import { ZodField, ZodObject } from '@nest-boot/validator';

@ZodObject({ unknownKeys: 'strict' })
export class AgentChatDto {
  @ZodField((z) => z.string().min(1).max(128).optional())
  id?: string;

  @ZodField((z) => z.literal('submit-message').optional())
  trigger?: 'submit-message';

  @ZodField((z) => z.strictObject({ thread: z.uuid() }).optional())
  memory?: { thread: string };

  @ZodField((z) =>
    z.tuple([
      z.strictObject({
        id: z.string().min(1).max(128),
        role: z.literal('user'),
        parts: z.tuple([
          z.strictObject({
            type: z.literal('text'),
            text: z.string().trim().min(1).max(4000),
          }),
        ]),
      }),
    ]),
  )
  messages!: [
    { id: string; role: 'user'; parts: [{ type: 'text'; text: string }] },
  ];
}
