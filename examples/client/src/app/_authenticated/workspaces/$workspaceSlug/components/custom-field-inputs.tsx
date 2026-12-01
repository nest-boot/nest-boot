import { useTranslation } from "react-i18next";

import { Button } from "@/components/thread-ui/button";
import { Input } from "@/components/thread-ui/input";
import { Select } from "@/components/thread-ui/select";
import { Textarea } from "@/components/thread-ui/textarea";
import type { CustomFieldType } from "@/gql/graphql";
import type {
  CustomFieldFormDefinition,
  CustomFieldFormError,
  useCustomFieldForm,
} from "../hooks/use-custom-field-form";

export function CustomFieldInputs({
  fields,
}: {
  fields: ReturnType<typeof useCustomFieldForm>;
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
  definition: CustomFieldFormDefinition;
  error?: CustomFieldFormError | null;
  validate: (
    definition: CustomFieldFormDefinition,
    inputs: Array<string>,
  ) => void;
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
