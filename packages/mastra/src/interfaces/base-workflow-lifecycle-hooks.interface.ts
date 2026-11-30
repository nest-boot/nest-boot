import type {
  WorkflowErrorCallbackInfo,
  WorkflowFinishCallbackResult,
  WorkflowStartCallbackInfo,
} from "@mastra/core/workflows";

/** Optional lifecycle hooks subclasses may implement as class methods. */
export interface BaseWorkflowLifecycleHooks {
  onStart?(info: WorkflowStartCallbackInfo): Promise<void> | void;
  onFinish?(result: WorkflowFinishCallbackResult): Promise<void> | void;
  onError?(errorInfo: WorkflowErrorCallbackInfo): Promise<void> | void;
}
