import type { ParamData } from "./param-data.type.js";

export type ParamsMetadata = Record<
  string,
  {
    index: number;
    data?: ParamData;
  }
>;
