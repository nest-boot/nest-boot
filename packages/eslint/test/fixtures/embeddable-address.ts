import { t } from "@mikro-orm/core";
import { Embeddable, Property } from "@mikro-orm/decorators/legacy";

@Embeddable()
export class EmbeddableAddress {
  @Property({ type: t.string })
  city!: string;
}
