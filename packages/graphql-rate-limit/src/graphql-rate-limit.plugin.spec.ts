import type { BaseContext, GraphQLRequestContext } from "@apollo/server";
import {
  type FieldComplexityEstimatorArgs,
  GraphQLSchemaHost,
} from "@nest-boot/graphql";
import { ModuleRef } from "@nestjs/core";
import { Test } from "@nestjs/testing";
import * as fc from "fast-check";
import {
  buildSchema,
  FieldNode,
  getOperationAST,
  GraphQLResolveInfo,
  Kind,
  parse,
} from "graphql";

import { MODULE_OPTIONS_TOKEN } from "./graphql-rate-limit.constants.js";
import { GraphQLRateLimitPlugin } from "./graphql-rate-limit.plugin.js";
import { GraphQLRateLimitStorage } from "./graphql-rate-limit.storage.js";
import {
  CostThrottleStatus,
  GraphQLRateLimitOptions,
} from "./interfaces/index.js";

interface TestExecutionListener {
  willResolveField(args: {
    args: Record<string, unknown>;
    info: GraphQLResolveInfo;
  }): (error: Error | null) => void;
}

interface TestRequestListener {
  didResolveOperation(args: GraphQLRequestContext<BaseContext>): Promise<void>;
  responseForOperation(): Promise<unknown>;
  executionDidStart(): Promise<TestExecutionListener | undefined>;
  willSendResponse(args: GraphQLRequestContext<BaseContext>): Promise<void>;
}

describe("GraphQLRateLimitPlugin", () => {
  const schema = buildSchema(/* GraphQL */ `
    type Item {
      name: String
    }

    type Query {
      hello: String!
      priced: Int!
      item: Item
    }

    input SkillOwnerInput {
      type: String!
    }

    input CreateSkillInput {
      owner: SkillOwnerInput!
    }

    type Mutation {
      update: UpdateResult!
      createSkill(input: CreateSkillInput!): ID!
    }

    type UpdateResult {
      status: String!
      details: Item!
    }
  `);
  const document = parse(/* GraphQL */ `
    query TestQuery {
      hello
      item {
        name
      }
    }
  `);
  const mutationDocument = parse(/* GraphQL */ `
    query OtherOperation {
      item {
        name
      }
    }

    mutation Update($include: Boolean!) {
      update {
        status
      }
      ...Repeated
      optional: update @include(if: $include) {
        status
      }
    }

    fragment Repeated on Mutation {
      update {
        details {
          name
        }
      }
    }
  `);
  const available: CostThrottleStatus = {
    blocked: false,
    maximumAvailable: 100,
    currentlyAvailable: 93,
    restoreRate: 5,
  };
  const restored: CostThrottleStatus = {
    ...available,
    currentlyAvailable: 97,
  };
  const reserve = vi
    .fn<GraphQLRateLimitStorage["reserve"]>()
    .mockResolvedValue(available);
  const refund = vi
    .fn<GraphQLRateLimitStorage["refund"]>()
    .mockResolvedValue(restored);
  const storage = { reserve, refund } as unknown as GraphQLRateLimitStorage;
  const schemaHost = { schema } as GraphQLSchemaHost;
  const moduleRef = {
    get: vi.fn(() => schemaHost),
  } as unknown as ModuleRef;
  const options: GraphQLRateLimitOptions = {
    maxComplexity: 1000,
    defaultComplexity: 0,
    keyPrefix: "graphql-rate-limit",
    restoreRate: 5,
    maximumAvailable: 100,
    getId: () => "client",
  };
  const createPlugin = (overrides?: Partial<GraphQLRateLimitOptions>) =>
    new GraphQLRateLimitPlugin(storage, moduleRef, {
      ...options,
      ...overrides,
    });
  const queryOperation = getOperationAST(document, "TestQuery") ?? undefined;
  const mutationContext = (include: boolean | null) =>
    ({
      request: { operationName: "Update", variables: { include } },
      document: mutationDocument,
      operation: getOperationAST(mutationDocument, "Update"),
    }) as unknown as GraphQLRequestContext<BaseContext>;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("charges at most the reservation and only writes back unused points", async () => {
    const document = parse("{ priced }");
    const operation = getOperationAST(document);
    const parentType = schema.getQueryType();
    assert(operation && parentType);
    const info = {
      parentType,
      fieldName: "priced",
      fieldNodes: operation.selectionSet.selections,
    } as unknown as GraphQLResolveInfo;
    const points = fc.integer({ min: 0, max: 100 });
    await fc.assert(
      fc.property(
        points,
        points,
        fc.boolean(),
        async (reserved, measured, failed) => {
          reserve.mockClear();
          refund.mockClear();
          parentType.getFields().priced.extensions = {
            complexity: ({ resolved }: FieldComplexityEstimatorArgs) =>
              resolved ? measured : reserved,
          };
          const warn = vi.fn();
          const context = {
            document,
            operation,
            request: {},
            logger: { warn },
            response: {
              body: {
                kind: "single",
                singleResult: failed
                  ? {
                      data: null,
                      errors: [{ message: "Serialization failed" }],
                    }
                  : { data: { priced: 1 } },
              },
            },
          } as unknown as GraphQLRequestContext<BaseContext>;
          const listener =
            (await createPlugin().requestDidStart()) as TestRequestListener;
          await listener.didResolveOperation(context);
          await listener.responseForOperation();
          const execution = await listener.executionDidStart();
          assert(execution);
          execution.willResolveField({ args: {}, info })(null);
          await listener.willSendResponse(context);

          const charged = failed ? reserved : Math.min(reserved, measured);
          expect(reserve.mock.calls).toEqual([["client", reserved]]);
          expect(refund.mock.calls).toEqual(
            charged < reserved ? [["client", reserved - charged]] : [],
          );
          expect(context.response.body).toMatchObject({
            singleResult: {
              extensions: {
                cost: {
                  requestedQueryCost: reserved,
                  actualQueryCost: charged,
                },
              },
            },
          });
          if (!failed && measured > reserved) {
            expect(warn).toHaveBeenCalledWith(
              expect.stringContaining(
                `reserved ${String(reserved)}, measured ${String(measured)}`,
              ),
            );
          } else {
            expect(warn).not.toHaveBeenCalled();
          }
        },
      ),
      {
        examples: [
          [0, 1, false],
          [5, 5, false],
          [9, 0, false],
          [9, 0, true],
        ],
      },
    );
  });

  it("settles successful fields, refunds unused cost, and reports throttle state", async () => {
    const response = {
      body: {
        kind: "single" as const,
        singleResult: {
          data: { hello: "world" },
          extensions: { traceId: "request-1" },
        },
      },
    };
    const context = {
      request: { operationName: "TestQuery", variables: {} },
      document,
      operation: queryOperation,
      response,
    } as unknown as GraphQLRequestContext<BaseContext>;
    const plugin = createPlugin({ defaultComplexity: 3 });
    const listener = (await plugin.requestDidStart()) as TestRequestListener;

    await listener.didResolveOperation(context);
    await listener.responseForOperation();

    const executionListener = await listener.executionDidStart();
    if (!executionListener) {
      throw new Error("Expected an execution listener");
    }
    const queryType = schema.getQueryType();
    if (!queryType) {
      throw new Error("Expected a query type");
    }

    const selections =
      document.definitions[0].kind === Kind.OPERATION_DEFINITION
        ? document.definitions[0].selectionSet.selections
        : [];
    for (const fieldName of ["hello", "item"]) {
      const fieldNode = selections.find(
        (selection): selection is FieldNode =>
          selection.kind === Kind.FIELD && selection.name.value === fieldName,
      );
      if (!fieldNode) {
        throw new Error(`Expected ${fieldName} field`);
      }

      const endField = executionListener.willResolveField({
        args: {},
        info: {
          parentType: queryType,
          fieldName,
          fieldNodes: [fieldNode],
        } as unknown as GraphQLResolveInfo,
      });
      endField(null);
    }

    await listener.willSendResponse(context);

    expect(reserve).toHaveBeenCalledWith("client", 7);
    expect(refund).toHaveBeenCalledWith("client", 3);
    expect(response.body.singleResult.extensions).toEqual({
      traceId: "request-1",
      cost: {
        requestedQueryCost: 7,
        actualQueryCost: 4,
        throttleStatus: restored,
      },
    });
  });

  it("rejects a request when the selected driver reports it as blocked", async () => {
    reserve.mockResolvedValueOnce({ ...available, blocked: true });
    const context = {
      request: { operationName: "TestQuery", variables: {} },
      document,
      operation: queryOperation,
    } as unknown as GraphQLRequestContext<BaseContext>;
    const plugin = createPlugin();
    const listener = (await plugin.requestDidStart()) as TestRequestListener;

    await listener.didResolveOperation(context);
    expect(reserve).not.toHaveBeenCalled();
    await expect(listener.responseForOperation()).resolves.toMatchObject({
      http: { status: 429 },
      body: { singleResult: { errors: [{ message: "Too Many Requests" }] } },
    });
  });

  it.each([
    { include: false, cost: 11 },
    { include: true, cost: 21 },
  ])(
    "reserves only the selected mutation fields with include=$include",
    async ({ include, cost }) => {
      const listener =
        (await createPlugin().requestDidStart()) as TestRequestListener;
      const context = mutationContext(include);

      await listener.didResolveOperation(context);
      await listener.responseForOperation();

      expect(reserve).toHaveBeenCalledWith("client", cost);
    },
  );

  it("reserves zero points for an aliased __typename mutation selection", async () => {
    const typeNameDocument = parse("mutation { type: __typename }");
    const context = {
      request: {},
      document: typeNameDocument,
      operation: getOperationAST(typeNameDocument),
    } as unknown as GraphQLRequestContext<BaseContext>;
    const listener = (await createPlugin({
      defaultComplexity: 7,
    }).requestDidStart()) as TestRequestListener;

    await listener.didResolveOperation(context);
    await listener.responseForOperation();

    expect(reserve).toHaveBeenCalledWith("client", 0);
  });

  it("skips complexity reservation when Apollo did not resolve an operation", async () => {
    const response = {
      body: {
        kind: "single" as const,
        singleResult: {
          data: { hello: "cached" },
        },
      },
    };
    const context = {
      request: { operationName: "Unknown", variables: {} },
      document: mutationDocument,
      operation: undefined,
      response,
    } as unknown as GraphQLRequestContext<BaseContext>;
    const listener =
      (await createPlugin().requestDidStart()) as TestRequestListener;

    await listener.didResolveOperation(context);
    await listener.responseForOperation();
    await expect(listener.executionDidStart()).resolves.toBeUndefined();
    await listener.willSendResponse(context);

    expect(reserve).not.toHaveBeenCalled();
  });

  it("defers invalid mutation directive variables to Apollo without reserving points", async () => {
    const listener =
      (await createPlugin().requestDidStart()) as TestRequestListener;

    await expect(
      listener.didResolveOperation(mutationContext(null)),
    ).resolves.toBeUndefined();
    expect(reserve).not.toHaveBeenCalled();

    const executionListener = await listener.executionDidStart();
    expect(() =>
      executionListener?.willResolveField({
        args: {},
        info: {} as unknown as GraphQLResolveInfo,
      }),
    ).toThrow(/Variable "\$include".*Boolean!.*null/);
  });

  it("defers missing required input fields to Apollo without reserving points", async () => {
    const createSkillDocument = parse(
      "mutation CreateSkill($input: CreateSkillInput!) { createSkill(input: $input) }",
    );
    const context = {
      request: {
        operationName: "CreateSkill",
        variables: { input: {} },
      },
      document: createSkillDocument,
      operation: getOperationAST(createSkillDocument, "CreateSkill"),
    } as unknown as GraphQLRequestContext<BaseContext>;
    const listener =
      (await createPlugin().requestDidStart()) as TestRequestListener;

    await expect(
      listener.didResolveOperation(context),
    ).resolves.toBeUndefined();
    expect(reserve).not.toHaveBeenCalled();

    const executionListener = await listener.executionDidStart();
    expect(() =>
      executionListener?.willResolveField({
        args: {},
        info: {} as unknown as GraphQLResolveInfo,
      }),
    ).toThrow(/Variable "\$input".*required field "owner"/);
  });

  it("uses configured complexity options", async () => {
    const context = {
      request: { operationName: "TestQuery", variables: {} },
      document,
      operation: queryOperation,
    } as unknown as GraphQLRequestContext<BaseContext>;
    const moduleRef = await Test.createTestingModule({
      providers: [
        GraphQLRateLimitPlugin,
        { provide: GraphQLRateLimitStorage, useValue: storage },
        { provide: GraphQLSchemaHost, useValue: schemaHost },
        {
          provide: MODULE_OPTIONS_TOKEN,
          useValue: {
            ...options,
            maxComplexity: 1,
            defaultComplexity: 7,
          },
        },
      ],
    }).compile();
    const plugin = moduleRef.get(GraphQLRateLimitPlugin);
    const listener = (await plugin.requestDidStart()) as TestRequestListener;

    await expect(listener.didResolveOperation(context)).rejects.toThrow(
      "Query is too complex: 15. Maximum allowed complexity: 1",
    );
    expect(reserve).not.toHaveBeenCalled();
    await moduleRef.close();
  });
});
