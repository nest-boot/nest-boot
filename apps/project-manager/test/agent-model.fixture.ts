import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';

import { z } from 'zod';

import { uuidIdSchema } from '../src/app/common/schemas/uuid-id.schema.js';

const contentBlock = z.discriminatedUnion('type', [
  z.object({ type: z.literal('text'), text: z.string() }),
  z.object({ type: z.literal('tool_use') }),
  z.object({ type: z.literal('tool_result'), content: z.unknown() }),
]);
const messagesRequest = z.object({
  model: z.string(),
  stream: z.boolean().optional(),
  system: z.array(z.object({ text: z.string() })).optional(),
  messages: z.array(
    z.object({ role: z.string(), content: z.array(contentBlock) }),
  ),
  tools: z.array(z.object({ name: z.string() })).optional(),
});
const toolCallSchema = z.object({
  name: z.string(),
  arguments: z.record(z.string(), z.unknown()),
});
export type ScriptCall = z.infer<typeof toolCallSchema>;
const scriptedScenario = z.object({
  scriptId: z.string(),
  calls: z.array(toolCallSchema),
});
const modelScenario = z.object({
  resource: z.enum(['issue', 'project']),
  statusId: uuidIdSchema,
  title: z.string(),
  lookup: z.boolean(),
});

/**
 * Starts a local Anthropic Messages endpoint for the agent and tool execution tests.
 * @returns The model endpoint and its recorded lookup results.
 */
export async function startAgentModel() {
  const lookupResults: { resource: string; content: unknown }[] = [];
  const reviews = new Map<string, () => Promise<string>>();
  const runs = new Map<
    string,
    {
      available: string[];
      outputs: unknown[];
      messages: { role: string; content: unknown }[];
    }
  >();
  const server = createServer((request, response) => {
    if (request.method !== 'POST' || request.url !== '/v1/messages') {
      response.writeHead(404).end();
      return;
    }
    let payload = '';
    request.setEncoding('utf8');
    request.on('data', (chunk: string) => {
      payload += chunk;
    });
    request.on('end', () => {
      void (async () => {
        try {
          const {
            model,
            messages: turns,
            stream,
            system = [],
            tools: available = [],
          } = messagesRequest.parse(JSON.parse(payload));
          const messages = [
            ...system.map(({ text }) => ({ role: 'system', content: text })),
            ...turns.flatMap(({ role, content }) =>
              content.flatMap<{ role: string; content: unknown }>((block) => {
                switch (block.type) {
                  case 'text':
                    return [{ role, content: block.text }];
                  case 'tool_result':
                    return [{ role: 'tool', content: block.content }];
                  case 'tool_use':
                    return [];
                }
              }),
            ),
          ];
          const userIndex = messages.findLastIndex(
            ({ role }) => role === 'user',
          );
          const user = messages[userIndex];
          const scenario = z
            .union([
              modelScenario,
              scriptedScenario,
              z.object({ reviewIssueId: uuidIdSchema }),
              z.object({
                action: z.enum(['POLISH', 'REWRITE', 'CONTINUE']),
                text: z.string(),
              }),
            ])
            .parse(JSON.parse(z.string().parse(user?.content)));
          const tools = messages
            .slice(userIndex + 1)
            .filter(({ role }) => role === 'tool');
          let calls: z.output<typeof toolCallSchema>[];
          let answer = 'Workspace request processed.';
          if ('action' in scenario) {
            calls = [];
            answer =
              scenario.text === 'invalid result'
                ? '{}'
                : JSON.stringify({
                    text: scenario.action + ' ' + scenario.text,
                  });
          } else if ('reviewIssueId' in scenario) {
            calls = tools.length
              ? []
              : [
                  {
                    name: 'get_issue',
                    arguments: { id: scenario.reviewIssueId },
                  },
                ];
            if (!calls.length) {
              answer = (await reviews.get(scenario.reviewIssueId)?.()) ?? '';
            }
          } else if ('scriptId' in scenario) {
            runs.set(scenario.scriptId, {
              available: available.map(({ name }) => name),
              outputs: tools.map(({ content }) => content),
              messages,
            });
            calls = scenario.calls.slice(tools.length, tools.length + 1);
          } else {
            const { resource, statusId, title, lookup } = scenario;
            calls =
              lookup && tools.length === 0
                ? [{ name: 'list_issue_statuses', arguments: {} }]
                : tools.length === (lookup ? 1 : 0)
                  ? Array.from({ length: lookup ? 2 : 1 }, () =>
                      resource === 'issue'
                        ? {
                            name: 'create_issue',
                            arguments: { statusId, title },
                          }
                        : {
                            name: 'create_project',
                            arguments: { name: title },
                          },
                    )
                  : [];
            if (lookup && tools.length === 1) {
              lookupResults.push({ resource, content: tools[0].content });
            }
          }
          const content = calls.length
            ? calls.map(({ name, arguments: input }) => ({
                type: 'tool_use' as const,
                id: `toolu_${randomUUID()}`,
                name,
                input,
              }))
            : [{ type: 'text' as const, text: answer }];
          const message = {
            id: `msg_${randomUUID()}`,
            type: 'message',
            role: 'assistant',
            model,
            content,
            stop_reason: calls.length ? 'tool_use' : 'end_turn',
            stop_sequence: null,
            usage: { input_tokens: 2, output_tokens: 3 },
          };

          if (stream) {
            const split = 'action' in scenario ? answer.indexOf(' ') : -1;
            const textChunks =
              split > 0
                ? [answer.slice(0, split), answer.slice(split)]
                : [answer];
            const events = [
              {
                type: 'message_start',
                message: {
                  ...message,
                  content: [],
                  stop_reason: null,
                  usage: { ...message.usage, output_tokens: 0 },
                },
              },
              ...content.flatMap((block, index) => [
                {
                  type: 'content_block_start',
                  index,
                  content_block:
                    block.type === 'tool_use'
                      ? { ...block, input: {} }
                      : { ...block, text: '' },
                },
                ...(block.type === 'tool_use'
                  ? [
                      {
                        type: 'input_json_delta',
                        partial_json: JSON.stringify(block.input),
                      },
                    ]
                  : textChunks.map((text) => ({ type: 'text_delta', text }))
                ).map((delta) => ({
                  type: 'content_block_delta',
                  index,
                  delta,
                })),
                { type: 'content_block_stop', index },
              ]),
              {
                type: 'message_delta',
                delta: {
                  stop_reason: message.stop_reason,
                  stop_sequence: message.stop_sequence,
                },
                usage: { output_tokens: message.usage.output_tokens },
              },
              { type: 'message_stop' },
            ];
            response.writeHead(200, { 'Content-Type': 'text/event-stream' });
            response.end(
              events
                .map(
                  (event) =>
                    `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`,
                )
                .join(''),
            );
          } else {
            response.writeHead(200, { 'Content-Type': 'application/json' });
            response.end(JSON.stringify(message));
          }
        } catch (error) {
          response.statusCode = 400;
          response.end(JSON.stringify({ error: { message: String(error) } }));
        }
      })();
    });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') {
    server.close();
    throw new Error('Could not bind the test model');
  }
  return {
    server,
    url: `http://127.0.0.1:${address.port}/v1`,
    lookupResults,
    reviews,
    runs,
  };
}
