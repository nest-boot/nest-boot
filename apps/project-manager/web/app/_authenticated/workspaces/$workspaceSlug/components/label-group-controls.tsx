import { useTranslation } from "react-i18next";
import { Select } from "@/components/thread-ui/select/index.js";
import type { Label } from "../hooks/use-label-catalog.js";
import type { LabelGroupType } from "@/gql/graphql.js";

export function LabelGroupSelect({
  groups,
  value,
  onChange,
  disabled = false,
  moving = false,
}: {
  groups: Array<Label>;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  moving?: boolean;
}) {
  const { t } = useTranslation("label");
  return (
    <Select<string>
      label={moving ? t("target") : t("group")}
      value={value}
      disabled={disabled}
      onValueChange={(v) => onChange(v ?? "")}
      items={[
        { value: "", label: t("ungrouped") },
        ...groups
          .filter((group) => !group.retiredAt || group.id === value)
          .map((g) => ({ value: g.id, label: g.name })),
      ]}
    />
  );
}

export function LabelGroupMode({
  value,
  onChange,
}: {
  value: LabelGroupType;
  onChange: (value: LabelGroupType) => void;
}) {
  const { t } = useTranslation("label");
  return (
    <Select<LabelGroupType>
      label={t("mode")}
      value={value}
      onValueChange={(v) => v && onChange(v)}
      items={[
        { value: "SINGLE_SELECT", label: t("single") },
        { value: "MULTI_SELECT", label: t("multi") },
      ]}
    />
  );
}
