/** Synchronous structural options passed at the top level of `BillingModule.forRoot` / `forRootAsync`. */
export interface BillingModuleExtrasOptions {
  /** Mounts `BillingWebhookController` (`false` disables HTTP webhook route mounting). */
  readonly webhookController?:
    | false
    | {
        readonly path?: string;
        readonly decorators?: readonly ClassDecorator[];
        /** Maximum raw webhook body size in bytes before returning `413 Payload Too Large` (defaults to `1_048_576`). */
        readonly maxBodyBytes?: number;
      };
  /** Mounts `BillingResolver` GraphQL queries and mutations (`false` disables GraphQL registration). */
  readonly resolver?:
    | false
    | {
        readonly decorators?: readonly ClassDecorator[];
      };
}
