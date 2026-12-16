import ISO6391 from "iso-639-1";
import { useTranslation } from "react-i18next";

import { Select } from "@/components/thread-ui/select";

const languages = ISO6391.getAllCodes().map((code) => ({
  value: code,
  label: ISO6391.getNativeName(code),
}));

const timezones = ["UTC", ...Intl.supportedValuesOf("timeZone")].map((id) => ({
  value: id,
  label: id,
}));

export function RegionalPreferenceSelect({
  preference,
  value,
  onChange,
  disabled,
}: {
  preference: "language" | "timezone";
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation("common");
  const options = preference === "language" ? languages : timezones;
  const items = options.some((item) => item.value === value)
    ? options
    : [{ value, label: value }, ...options];
  return (
    <Select<string>
      label={
        preference === "language"
          ? t("preferences.language")
          : t("preferences.timezone")
      }
      value={value}
      items={items}
      disabled={disabled}
      onValueChange={(next) => {
        if (next !== null) onChange(next);
      }}
    />
  );
}
