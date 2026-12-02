import { SOURCE_PRIMITIVE } from "../constants/agent-discovery.constants.js";

export interface DiscoveryWrappedPrimitive {
  [SOURCE_PRIMITIVE]?: object;
}
