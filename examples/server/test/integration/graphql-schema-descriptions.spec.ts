import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { Kind, parse, type StringValueNode } from 'graphql';

const schemaUrl = new URL('../../schema.gql', import.meta.url);
const rootOperationTypes = new Set(['Query', 'Mutation', 'Subscription']);

describe('GraphQL schema descriptions', () => {
  it('documents every type, interface, input, enum, enum value, scalar, field, and argument in schema.gql', async () => {
    const sdl = await readFile(fileURLToPath(schemaUrl), 'utf8');
    const document = parse(sdl);
    const missing: string[] = [];

    const record = (label: string, description?: StringValueNode) => {
      if (!description?.value.trim()) {
        missing.push(label);
      }
    };

    for (const definition of document.definitions) {
      switch (definition.kind) {
        case Kind.OBJECT_TYPE_DEFINITION: {
          const typeName = definition.name.value;
          if (!rootOperationTypes.has(typeName)) {
            record(`Type ${typeName}`, definition.description);
          }
          for (const field of definition.fields ?? []) {
            record(`Field ${typeName}.${field.name.value}`, field.description);
            for (const arg of field.arguments ?? []) {
              record(
                `Arg ${typeName}.${field.name.value}(${arg.name.value})`,
                arg.description,
              );
            }
          }
          break;
        }
        case Kind.INTERFACE_TYPE_DEFINITION: {
          const typeName = definition.name.value;
          record(`Interface ${typeName}`, definition.description);
          for (const field of definition.fields ?? []) {
            record(
              `InterfaceField ${typeName}.${field.name.value}`,
              field.description,
            );
            for (const arg of field.arguments ?? []) {
              record(
                `InterfaceArg ${typeName}.${field.name.value}(${arg.name.value})`,
                arg.description,
              );
            }
          }
          break;
        }
        case Kind.INPUT_OBJECT_TYPE_DEFINITION: {
          const typeName = definition.name.value;
          record(`Input ${typeName}`, definition.description);
          for (const field of definition.fields ?? []) {
            record(
              `InputField ${typeName}.${field.name.value}`,
              field.description,
            );
          }
          break;
        }
        case Kind.ENUM_TYPE_DEFINITION: {
          const typeName = definition.name.value;
          record(`Enum ${typeName}`, definition.description);
          for (const value of definition.values ?? []) {
            record(
              `EnumValue ${typeName}.${value.name.value}`,
              value.description,
            );
          }
          break;
        }
        case Kind.SCALAR_TYPE_DEFINITION: {
          record(`Scalar ${definition.name.value}`, definition.description);
          break;
        }
        case Kind.UNION_TYPE_DEFINITION: {
          record(`Union ${definition.name.value}`, definition.description);
          break;
        }
        default:
          break;
      }
    }

    expect(missing).toEqual([]);
  });
});
