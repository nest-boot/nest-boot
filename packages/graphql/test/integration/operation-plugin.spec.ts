import { EventEmitter, on, once } from "node:events";

import { buildSchema, parse } from "graphql";
import { createYoga, isAsyncIterable } from "graphql-yoga";

import { createAsyncIterator } from "../../src/utils/create-async-iterator.util.js";
import { operationPlugin } from "../../src/utils/operation-plugin.util.js";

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
