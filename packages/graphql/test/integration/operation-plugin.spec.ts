import { EventEmitter, on, once } from "node:events";
import { setImmediate } from "node:timers/promises";

import { buildSchema, parse } from "graphql";
import { createYoga, isAsyncIterable } from "graphql-yoga";

import type { GraphQLPlugin } from "../../src/types/graphql-plugin.type.js";
import { createAsyncIterator } from "../../src/utils/create-async-iterator.util.js";
import { operationPlugin } from "../../src/utils/operation-plugin.util.js";
import { prepareQuerySchema } from "../../src/utils/prepare-query-schema.util.js";
import { setExecutionHooks } from "../../src/utils/set-execution-hooks.util.js";

it("applies validation rules to the owning Yoga instance only", async () => {
  const schema = buildSchema("type Query { value: Int }");
  const restricted = createYoga({
    schema,
    plugins: [
      operationPlugin({ introspection: false, maxRecursiveSelections: 2 }),
    ],
  });
  const open = createYoga({
    schema,
    plugins: [
      operationPlugin({ introspection: true, maxRecursiveSelections: false }),
    ],
  });
  try {
    for (const query of [
      '{ __type(name: "Query") { name } }',
      "{ a: value b: value c: value }",
    ]) {
      const document = parse(query);
      expect(
        restricted.getEnveloped().validate(schema, document),
      ).not.toHaveLength(0);
      expect(open.getEnveloped().validate(schema, document)).toHaveLength(0);
    }
    expect(
      restricted
        .getEnveloped()
        .validate(schema, parse("{ a: value b: value }")),
    ).toHaveLength(0);
  } finally {
    await Promise.all([restricted.dispose(), open.dispose()]);
  }
});

it("releases pending sources on disconnect and ends only active responses on disposal", async () => {
  const schema = buildSchema(
    "type Query { value: Int } type Subscription { tick: Int }",
  );
  const yoga = createYoga({ schema, plugins: [operationPlugin({})] });
  const { subscribe } = yoga.getEnveloped();
  const open = (destroyed = false) => {
    const res = Object.assign(new EventEmitter(), {
      destroyed,
      end: vi.fn(() => res.emit("close")),
    });
    const started = once(res, "starting");
    const source = once(res, "ready").then(() => on(res, "tick"));
    const stream = subscribe({
      schema,
      document: parse("subscription { tick }"),
      contextValue: { res },
      subscribeFieldResolver: (
        _root: unknown,
        _args: unknown,
        context: object,
      ) => {
        res.emit("starting");
        return createAsyncIterator(source, undefined, context);
      },
    });
    return { res, started, stream };
  };
  const first = open();
  const second = open();
  const disconnected = open(true);
  try {
    await Promise.all([first.started, second.started, disconnected.started]);
    first.res.emit("close");
    first.res.emit("ready");
    second.res.emit("ready");
    disconnected.res.emit("ready");
    const streams = await Promise.all([
      first.stream,
      second.stream,
      disconnected.stream,
    ]);
    expect(streams.every(isAsyncIterable)).toBe(true);
    expect(disconnected.res.listenerCount("tick")).toBe(0);
    expect(first.res.listenerCount("tick")).toBe(0);
    expect(second.res.listenerCount("tick")).toBe(1);
  } finally {
    await yoga.dispose();
  }
  expect(first.res.end).not.toHaveBeenCalled();
  expect(second.res.end).toHaveBeenCalledOnce();
  expect(second.res.listenerCount("tick")).toBe(0);
});

it("skips late children of a failed event before the next event starts", async () => {
  const schema = prepareQuerySchema(
    buildSchema(`
      type Query { count: Int }
      type Subscription { change: Change! }
      type Change { check: Int!, nested: Child }
      type Child { value: Int }
    `),
  );
  const hooks: GraphQLPlugin = {
    onSubscribe({ context }) {
      setExecutionHooks(context, {
        onEvent: async () => undefined,
        onField: () => ({ complete: () => undefined }),
      });
    },
  };
  const yoga = createYoga({ schema, plugins: [operationPlugin({}), hooks] });
  const res = new EventEmitter();
  const lateValue = vi.fn(() => 1);
  try {
    const { subscribe } = yoga.getEnveloped();
    const stream = await subscribe({
      schema,
      contextValue: { res },
      document: parse("subscription { change { check nested { value } } }"),
      async *subscribeFieldResolver() {
        const nested = once(res, "release").then(() => ({ value: lateValue }));
        yield { change: { check: null, nested } };
        // The first result has been delivered. Let its pending field finish before the next event.
        res.emit("release");
        await setImmediate();
        yield { change: { check: 1, nested: { value: 2 } } };
      },
    });
    assert(isAsyncIterable(stream));
    const results = [];
    for await (const result of stream) {
      results.push(result);
    }
    expect(results).toMatchObject([
      { errors: [{ path: ["change", "check"] }] },
      { data: { change: { check: 1, nested: { value: 2 } } } },
    ]);
    expect(lateValue).not.toHaveBeenCalled();
  } finally {
    res.emit("close");
    await yoga.dispose();
  }
});
