import { Clock, Languages } from "lucide-react";
import ISO6391 from "iso-639-1";
import { useTranslation } from "react-i18next";
import { Card } from "@/components/thread-ui/card/index.js";
import { List, ListSelect } from "@/components/thread-ui/list/index.js";
import { PageLayoutSection } from "@/components/thread-ui/page-layout/index.js";

const languages = ISO6391.getAllCodes().map((code) => ({
  value: code,
  label: ISO6391.getNativeName(code),
}));

const timezones = ["UTC", ...Intl.supportedValuesOf("timeZone")].map((id) => ({
  value: id,
  label: (
    <span className="min-w-0 truncate in-data-[slot=select-item]:wrap-anywhere in-data-[slot=select-item]:whitespace-normal">
      {id}
    </span>
  ),
}));

type RegionalPreferences = { language: string; timezone: string };

function withCurrentValue<T extends { value: string }>(
  options: Array<T>,
  value: string,
) {
  return options.some((option) => option.value === value)
    ? options
    : [{ value, label: value }, ...options];
}

export function RegionalPreferencesSection({
  values,
  onChange,
  disabled,
  descriptions,
}: {
  values: RegionalPreferences;
  onChange: (field: keyof RegionalPreferences, value: string) => void;
  disabled?: boolean;
  descriptions?: RegionalPreferences;
}) {
  const { t } = useTranslation("common");
  const title = t("preferences.title");
  return (
    <PageLayoutSection title={title}>
      <Card flush>
        <List aria-label={title}>
          <ListSelect
            icon={<Languages />}
            label={t("preferences.language")}
            description={descriptions?.language}
            items={withCurrentValue(languages, values.language)}
            value={values.language}
            disabled={disabled}
            onValueChange={(value) => {
              if (value !== null) onChange("language", value);
            }}
          />
          <ListSelect
            icon={<Clock />}
            label={t("preferences.timezone")}
            description={descriptions?.timezone}
            items={withCurrentValue(timezones, values.timezone)}
            value={values.timezone}
            disabled={disabled}
            onValueChange={(value) => {
              if (value !== null) onChange("timezone", value);
            }}
          />
        </List>
      </Card>
    </PageLayoutSection>
  );
}
