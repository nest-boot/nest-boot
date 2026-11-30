import { useQuery } from "@apollo/client/react";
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
  query CreateFormCustomFields($ownerType: CustomFieldOwnerType!) {
    customFieldDefinitions(ownerType: $ownerType) {
      id
      name
      description
      type
      validations
      readRoles
      writeRoles
    }
  }
`);

type Definition = CreateFormCustomFieldsQuery["customFieldDefinitions"][number];
const ownerSubjects: Record<CustomFieldOwnerType, string> = {
  ISSUE: "Issue",
  PROJECT: "Project",
  FILE: "File",
};
const validationSchema = z.object({
  required: z.boolean().optional(),
  min: z.number().optional(),
  max: z.number().optional(),
  options: z.array(z.object({ id: z.string(), label: z.string() })).optional(),
});

export function useCreateCustomFields(
  workspace: string,
  ownerType: CustomFieldOwnerType,
  editing: boolean,
) {
  const ability = useAbility();
  const subject = ownerSubjects[ownerType];
  const canFill =
    ability.can("create", subject, "customFields") &&
    ability.can("read", subject, "customFields");
  const query = useQuery(definitionsQuery, {
    variables: { ownerType },
    context: { ...workspaceRequest(workspace), queryDeduplication: false },
    fetchPolicy: "no-cache",
    skip: editing || !canFill,
  });
  const { roles } = useAuthWorkspaceMemberContext();
  const definitions = !canFill
    ? []
    : query.data?.customFieldDefinitions.filter(
        ({ readRoles, writeRoles }) =>
          (readRoles == null ||
            readRoles.some((role) => roles.includes(role))) &&
          (writeRoles == null ||
            writeRoles.some((role) => roles.includes(role))),
      );
  const ready = editing || (!!definitions && !query.loading && !query.error);
  function values(data: FormData): Array<CustomFieldValueInput> {
    if (!ready || !definitions)
      throw new Error("Field definitions unavailable");
    const fields: Array<CustomFieldValueInput> = [];
    for (const definition of definitions) {
      const inputs = data.getAll(definition.id).map(String);
      const value =
        definition.type === "TEXT_LIST" && definition.validations.options
          ? inputs.length
            ? inputs
            : undefined
          : parseCustomFieldValue(definition.type, inputs[0] ?? "");
      if (value !== undefined)
        fields.push({ definitionId: definition.id, value });
    }
    return fields;
  }
  return {
    definitions,
    ready,
    error: query.error,
    retry: () => query.refetch(),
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
        <Button
          type="button"
          variant="outline"
          onClick={() => void fields.retry().catch(() => {})}
        >
          {t("action.retry")}
        </Button>
      </div>
    );
  if (!fields.ready) return <p role="status">{t("custom_fields.loading")}</p>;
  if (!fields.definitions?.length) return null;
  return (
    <div className="col-span-full grid gap-4">
      {fields.definitions.map((definition) => (
        <CustomFieldInput key={definition.id} definition={definition} />
      ))}
    </div>
  );
}

function CustomFieldInput({ definition }: { definition: Definition }) {
  const { t } = useTranslation("common");
  const { id, name, type, description } = definition;
  const rules = validationSchema.parse(definition.validations);
  const props = {
    name: id,
    label: name,
    required: rules.required,
    description: description ?? undefined,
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
      <Select<string, boolean>
        {...props}
        items={items}
        multiple={multiple}
        placeholder={t("custom_fields.select")}
      />
    );
  }
  function validate(input: HTMLInputElement | HTMLTextAreaElement) {
    try {
      parseCustomFieldValue(type, input.value);
      input.setCustomValidity("");
    } catch {
      input.setCustomValidity(t("custom_fields.invalid"));
    }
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
        onChange={(event) => validate(event.currentTarget)}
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
      onChange={(event) => validate(event.currentTarget)}
    />
  );
}
