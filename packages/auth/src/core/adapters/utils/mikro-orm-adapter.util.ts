import type { BetterAuthOptions } from "better-auth";
import { createAdapterFactory } from "better-auth/adapters";

import { runAuthQuery } from "../../../common/utils/run-auth-query.util.js";
import { authEntityMap } from "../../constants/auth-entity-map.constants.js";
import type { MikroOrmAdapterConfig } from "../interfaces/mikro-orm-adapter-config.interface.js";
import { createMikroOrmAdapterConfig } from "./create-mikro-orm-adapter-config.util.js";
import { createMikroOrmCustomAdapter } from "./create-mikro-orm-custom-adapter.util.js";

export const mikroOrmAdapter = ({
  beforeCreate,
  orm,
  entities = authEntityMap,
  defaultUserRole,
  debugLogs,
}: MikroOrmAdapterConfig) => {
  return (options: BetterAuthOptions) => {
    const adapterConfig = createMikroOrmAdapterConfig(debugLogs);
    const adapterFactory = createAdapterFactory({
      config: {
        ...adapterConfig,
        transaction: async (callback) =>
          await runAuthQuery(
            orm.em,
            async (authEm) =>
              await authEm.transactional(async (em) => {
                const transactionAdapter = createAdapterFactory({
                  config: {
                    ...adapterConfig,
                    transaction: false,
                  },
                  adapter: createMikroOrmCustomAdapter({
                    beforeCreate,
                    defaultUserRole,
                    em,
                    entities,
                    inTransaction: true,
                  }),
                })(options);

                return await callback(transactionAdapter);
              }),
          ),
      },
      adapter: createMikroOrmCustomAdapter({
        beforeCreate,
        defaultUserRole,
        em: orm.em,
        entities,
      }),
    });

    return adapterFactory(options);
  };
};
