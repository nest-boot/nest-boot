/** Configuration for the temporary upload HTTP controller. */
export interface FileUploadRestOptions {
  /** Mounts the REST upload endpoint (`POST /uploads` by default). Defaults to false. */
  enabled?: boolean;

  /** Static route path under the Nest global prefix for the REST upload endpoint. Defaults to `/uploads`. */
  path?: string;

  /**
   * Class decorators applied to the upload controller, defaulting to `[]`.
   *
   * Supports both metadata decorators (such as `Public()` or `SkipThrottle()`) and
   * Nest enhancers (`@UseGuards`, `@UseInterceptors`, `@UsePipes`, `@UseFilters`).
   */
  decorators?: ClassDecorator[];
}
