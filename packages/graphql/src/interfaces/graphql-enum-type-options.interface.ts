/** Schema metadata shared by all registrations of one enum type. */
export interface GraphQLEnumTypeOptions {
  name: string;
  description: string;
  directives?: string[];
}
