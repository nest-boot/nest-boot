import { Clock, Languages } from "lucide-react";
import ISO6391 from "iso-639-1";
import { useTranslation } from "react-i18next";
import { ListSelect } from "@/components/thread-ui/list/index.js";

import { Select } from "@/components/thread-ui/select";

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

export function RegionalPreferenceSelect({
  preference,
  asListItem = false,
  description,
  value,
  onChange,
  disabled,
}: {
  preference: "language" | "timezone";
  value: string;
  onChange: (value: string) => void;
  asListItem?: boolean;
  description?: string;
  disabled?: boolean;
}) {
  const { t } = useTranslation("common");
  const options = preference === "language" ? languages : timezones;
  const items = options.some((item) => item.value === value)
    ? options
    : [{ value, label: value }, ...options];
  const label =
    preference === "language"
      ? t("preferences.language")
      : t("preferences.timezone");
  const props = {
    label,
    description,
    value,
    items,
    disabled,
    onValueChange(next: string | null) {
      if (next !== null) onChange(next);
    },
  };
  return asListItem ? (
    <ListSelect
      {...props}
      icon={preference === "language" ? <Languages /> : <Clock />}
    />
  ) : (
    <Select {...props} />
  );
}
