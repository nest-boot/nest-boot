/** Application-generated primary key shared by module registrations. */
export interface EntityPrimaryKey {
  /** PostgreSQL column type. All three types are exposed as strings. */
  readonly type: "uuid" | "bigint" | "text";
  /** Generates a unique ID synchronously, in the database's canonical string representation. */
  readonly generate: () => string;
}
