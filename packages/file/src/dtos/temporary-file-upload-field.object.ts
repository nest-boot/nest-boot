import { Field, ObjectType } from "@nest-boot/graphql";

/** GraphQL object representing one required presigned POST form field. */
@ObjectType({
  description:
    "A single key-value form field that must be included in a presigned multipart `POST` upload request.",
})
export class TemporaryFileUploadField {
  /** Form field name. */
  @Field(() => String, {
    description:
      "Form field name required by the object-storage upload policy.",
  })
  name!: string;

  /** Form field value. */
  @Field(() => String, {
    description:
      "Form field value required by the object-storage upload policy.",
  })
  value!: string;
}
