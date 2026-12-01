import { useApolloClient } from "@apollo/client/react";
import { getCustomFieldRuleViolation } from "@nest-boot/custom-field/value-rules";
import { useEffect, useMemo, useState } from "react";
import { z } from "zod";

import { graphql } from "@/gql";
import { useAbility } from "@/contexts/ability-context";
import { useAuthWorkspaceMemberContext } from "../contexts/auth-workspace-member-context";
import { parseCustomFieldValue } from "../components/custom-field-values";
import { workspaceRequest } from "../components/workspace-form";
import type {
  CreateFormCustomFieldsQuery,
  CustomFieldOwnerType,
  CustomFieldType,
  CustomFieldValueInput,
} from "@/gql/graphql";

const definitionsQuery = graphql(`
  query CreateFormCustomFields(
    $ownerType: CustomFieldOwnerType!
    $first: Int!
    $after: String
  ) {
    customFieldDefinitions(
      ownerType: $ownerType
      first: $first
      after: $after
    ) {
      edges {
        node {
          id
          name
          description
          type
          validations
          readRoles
          writeRoles
        }
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
`);

const ownerSubjects: Record<CustomFieldOwnerType, string> = {
  ISSUE: "Issue",
  PROJECT: "Project",
};
const validationSchema = z.object({
  required: z.boolean().optional(),
  min: z.number().optional(),
  max: z.number().optional(),
  regex: z.string().optional(),
  options: z.array(z.object({ id: z.string(), label: z.string() })).optional(),
});

type DefinitionPage = CreateFormCustomFieldsQuery["customFieldDefinitions"];
type DefinitionNode = DefinitionPage["edges"][number]["node"];
export type CustomFieldFormDefinition = Omit<DefinitionNode, "validations"> & {
  validations: z.infer<typeof validationSchema>;
};
export type CustomFieldFormError =
  | NonNullable<ReturnType<typeof getCustomFieldRuleViolation>>
  | "invalid";

function readField(
  definition: CustomFieldFormDefinition,
  inputs: Array<string>,
) {
  try {
    const { type, validations } = definition;
    const parsed = parseCustomFieldValue(
      type,
      type === "TEXT_LIST" && validations.options ? inputs : (inputs[0] ?? ""),
    );
    const error = getCustomFieldRuleViolation(
      type.toLowerCase() as Lowercase<CustomFieldType>,
      validations,
      parsed?.value,
    );
    return { value: parsed?.text, error };
  } catch {
    return { value: undefined, error: "invalid" as const };
  }
}

export function useCustomFieldForm(
  workspace: string,
  ownerType: CustomFieldOwnerType,
  editing: boolean,
) {
  const [errors, setErrors] = useState<
    Record<string, CustomFieldFormError | null>
  >({});
  const ability = useAbility();
  const subject = ownerSubjects[ownerType];
  const canFill =
    ability.can("create", subject) && ability.can("read", subject);
  const client = useApolloClient();
  const [attempt, setAttempt] = useState(0);
  const request = useMemo(
    () => (editing || !canFill ? null : { workspace, ownerType, attempt }),
    [workspace, ownerType, editing, canFill, attempt],
  );
  const [result, setResult] = useState<{
    request: NonNullable<typeof request>;
    fields?: Array<CustomFieldFormDefinition>;
    failed?: boolean;
  }>();
  useEffect(() => {
    if (!request) return;
    const controller = new AbortController();
    async function loadFields(scope: NonNullable<typeof request>) {
      const fields: Array<CustomFieldFormDefinition> = [];
      let after: string | null = null;
      for (;;) {
        const { data }: { data?: CreateFormCustomFieldsQuery } =
          await client.query({
            query: definitionsQuery,
            variables: { ownerType: scope.ownerType, first: 50, after },
            context: {
              ...workspaceRequest(scope.workspace),
              queryDeduplication: false,
              fetchOptions: { signal: controller.signal },
            },
            fetchPolicy: "no-cache",
          });
        if (controller.signal.aborted) return;
        const page: DefinitionPage | undefined = data?.customFieldDefinitions;
        if (!page) throw new Error("Field definitions unavailable");
        for (const { node } of page.edges) {
          fields.push({
            ...node,
            validations: validationSchema.parse(node.validations),
          });
        }
        if (!page.pageInfo.hasNextPage) break;
        const cursor: DefinitionPage["pageInfo"]["endCursor"] =
          page.pageInfo.endCursor;
        if (!cursor || cursor === after)
          throw new Error("Missing next page cursor");
        after = cursor;
      }
      setResult({ request: scope, fields });
    }
    void loadFields(request).catch(() => {
      if (!controller.signal.aborted) setResult({ request, failed: true });
    });
    return () => controller.abort();
  }, [client, request]);
  const current = result?.request === request ? result : undefined;
  const { roles } = useAuthWorkspaceMemberContext();
  const definitions = !request
    ? []
    : current?.fields?.filter(
        ({ readRoles, writeRoles }) =>
          (readRoles == null ||
            readRoles.some((role) => roles.includes(role))) &&
          (writeRoles == null ||
            writeRoles.some((role) => roles.includes(role))),
      );
  const ready = definitions !== undefined;
  function validate(
    definition: CustomFieldFormDefinition,
    inputs: Array<string>,
  ) {
    const { error } = readField(definition, inputs);
    setErrors((previous) =>
      previous[definition.id] === error
        ? previous
        : { ...previous, [definition.id]: error },
    );
  }
  function validateAndCollectValues(
    data: FormData,
  ): Array<CustomFieldValueInput> | null {
    if (!definitions) throw new Error("Field definitions unavailable");
    const fields: Array<CustomFieldValueInput> = [];
    const invalid: Record<string, CustomFieldFormError> = {};
    for (const definition of definitions) {
      const { value, error } = readField(
        definition,
        data.getAll(definition.id).map(String),
      );
      if (error) invalid[definition.id] = error;
      else if (value !== undefined)
        fields.push({ definitionId: definition.id, value });
    }
    setErrors(invalid);
    return Object.keys(invalid).length ? null : fields;
  }
  return {
    definitions,
    errors,
    validate,
    ready,
    error: current?.failed,
    retry: () => setAttempt((previous) => previous + 1),
    validateAndCollectValues,
  };
}
