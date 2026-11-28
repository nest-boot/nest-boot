import { ZodField, ZodObject } from '@nest-boot/validator';

@ZodObject()
export class AgentThreadPageDto {
  @ZodField((z) => z.coerce.number().int().min(0).max(10000).default(0))
  page = 0;
}
