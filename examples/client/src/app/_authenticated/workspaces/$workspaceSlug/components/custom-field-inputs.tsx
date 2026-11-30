import { useApolloClient } from "@apollo/client/react";
import { getCustomFieldRuleViolation } from "@nest-boot/custom-field/value-rules";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { z } from "zod";

import { Button } from "@/components/thread-ui/button";
import { Select } from "@/components/thread-ui/select";
import { Input } from "@/components/thread-ui/input";
import { Textarea } from "@/components/thread-ui/textarea";
import { graphql } from "@/gql";
import { useAbility } from "@/contexts/ability-context";
import { useAuthWorkspaceMemberContext } from "../contexts/auth-workspace-member-context";
import { parseCustomFieldValue } from "./custom-field-values";
import { workspaceRequest } from "./workspace-form";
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
type Definition = Omit<DefinitionNode, "validations"> & {
  validations: z.infer<typeof validationSchema>;
};
type ValueError =
  | NonNullable<ReturnType<typeof getCustomFieldRuleViolation>>
  | "invalid";

function readField(definition: Definition, inputs: Array<string>) {
  try {
    const { type, validations } = definition;
    const value =
      type === "TEXT_LIST" && validations.options
        ? inputs.length
          ? inputs
          : undefined
        : parseCustomFieldValue(type, inputs[0] ?? "");
    const error = getCustomFieldRuleViolation(
      type.toLowerCase() as Lowercase<CustomFieldType>,
      validations,
      value,
    );
    return { value, error };
  } catch {
    return { value: undefined, error: "invalid" as const };
  }
}

export function useCreateCustomFields(
  workspace: string,
  ownerType: CustomFieldOwnerType,
  editing: boolean,
) {
  const [errors, setErrors] = useState<Record<string, ValueError | null>>({});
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
    fields?: Array<DefinitionNode>;
    failed?: boolean;
  }>();
  useEffect(() => {
    if (!request) return;
    const controller = new AbortController();
    async function loadFields(scope: NonNullable<typeof request>) {
      const fields: Array<DefinitionNode> = [];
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
        fields.push(...page.edges.map(({ node }) => node));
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
    : current?.fields
        ?.filter(
          ({ readRoles, writeRoles }) =>
            (readRoles == null ||
              readRoles.some((role) => roles.includes(role))) &&
            (writeRoles == null ||
              writeRoles.some((role) => roles.includes(role))),
        )
        .map((field) => ({
          ...field,
          validations: validationSchema.parse(field.validations),
        }));
  const ready = definitions !== undefined;
  function validate(definition: Definition, inputs: Array<string>) {
    const { error } = readField(definition, inputs);
    setErrors((previous) =>
      previous[definition.id] === error
        ? previous
        : { ...previous, [definition.id]: error },
    );
  }
  function values(data: FormData): Array<CustomFieldValueInput> | null {
    if (!ready || !definitions)
      throw new Error("Field definitions unavailable");
    const fields: Array<CustomFieldValueInput> = [];
    const invalid: Record<string, ValueError> = {};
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
    values,
  };
}

export function CustomFieldInputs({
  fields,
}: {
  fields: ReturnType<typeof useCreateCustomFields>;
}) {
  const { t } = useTranslation("common");
  if (fields.error)
    return (
      <div role="alert">
        {t("custom_fields.load_failed")}{" "}
        <Button type="button" variant="outline" onClick={fields.retry}>
          {t("action.retry")}
        </Button>
      </div>
    );
  if (!fields.ready) return <p role="status">{t("custom_fields.loading")}</p>;
  if (!fields.definitions?.length) return null;
  return (
    <div className="col-span-full grid gap-4">
      {fields.definitions.map((definition) => (
        <CustomFieldInput
          key={definition.id}
          definition={definition}
          error={fields.errors[definition.id]}
          validate={fields.validate}
        />
      ))}
    </div>
  );
}

function CustomFieldInput({
  definition,
  error,
  validate,
}: {
  definition: Definition;
  error?: ValueError | null;
  validate: (definition: Definition, inputs: Array<string>) => void;
}) {
  const { t } = useTranslation("common");
  const { id, name, type, description } = definition;
  const rules = definition.validations;
  const messages = {
    invalid: () => t("custom_fields.invalid"),
    required: () => t("custom_fields.required"),
    min: () => t("custom_fields.min", { min: rules.min }),
    max: () => t("custom_fields.max", { max: rules.max }),
    regex: () => t("custom_fields.regex", { regex: rules.regex }),
    options: () => t("custom_fields.options"),
  };
  const props = {
    name: id,
    label: name,
    required: rules.required,
    description: description ?? undefined,
    error: error ? messages[error]() : undefined,
  };
  if (type === "BOOLEAN" || rules.options) {
    const multiple = type === "TEXT_LIST";
    const options = rules.options ?? [
      { id: "true", label: t("custom_fields.yes") },
      { id: "false", label: t("custom_fields.no") },
    ];
    const items = options.map((option) => ({
      value: option.id,
      label: option.label,
    }));
    if (!multiple && !rules.required)
      items.unshift({ value: "", label: t("custom_fields.select") });
    return (
      <div onInvalidCapture={() => validate(definition, [])}>
        <Select<string, boolean>
          {...props}
          items={items}
          onValueChange={(value) =>
            validate(definition, Array.isArray(value) ? value : [value ?? ""])
          }
          multiple={multiple}
          placeholder={t("custom_fields.select")}
        />
      </div>
    );
  }
  if (type === "TEXTAREA" || type === "JSON" || type.endsWith("_LIST")) {
    const hint =
      type === "JSON"
        ? t("custom_fields.json")
        : type === "DATETIME_LIST"
          ? t("custom_fields.timestamps")
          : type.endsWith("_LIST")
            ? t("custom_fields.lines")
            : undefined;
    return (
      <Textarea
        {...props}
        description={[description, hint].filter(Boolean).join(" ")}
        onInvalid={(event) => validate(definition, [event.currentTarget.value])}
        onChange={(event) => validate(definition, [event.currentTarget.value])}
      />
    );
  }
  const inputTypes: Partial<Record<CustomFieldType, string>> = {
    INTEGER: "number",
    DECIMAL: "number",
    DATE: "date",
    DATETIME: "datetime-local",
    URL: "url",
  };
  return (
    <Input
      {...props}
      type={inputTypes[type] ?? "text"}
      min={rules.min}
      max={rules.max}
      step={type === "INTEGER" ? 1 : "any"}
      placeholder={type === "MONEY" ? "19.99 USD" : undefined}
      onInvalid={(event) => validate(definition, [event.currentTarget.value])}
      onChange={(event) => validate(definition, [event.currentTarget.value])}
    />
  );
}
