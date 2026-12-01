import { createTsNodeLoader } from "./utils/create-ts-node-loader.util.js";

export const { initialize, resolve, load } = createTsNodeLoader();
