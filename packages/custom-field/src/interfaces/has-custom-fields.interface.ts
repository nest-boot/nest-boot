import { InterfaceType } from "@nest-boot/graphql";

@InterfaceType({
  description:
    "Interface implemented by workspace domain resources that support dynamic custom field values.",
})
export abstract class HasCustomFields {}
