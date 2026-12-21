/**
 * Relative execution order among registered middleware.
 * @template Target - A middleware class or request-context middleware name.
 */
export interface MiddlewareOrder<Target> {
  /** Run before all matching registrations. Missing targets are ignored. */
  before?: readonly Target[];
  /** Run after all matching registrations. Missing targets are ignored. */
  after?: readonly Target[];
}
