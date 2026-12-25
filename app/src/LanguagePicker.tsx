import { Select } from "@fluentui/react-components";
import { languages, readLanguage, t, type Language } from "./i18n";

export default function LanguagePicker({
  value,
  change,
  disabled,
  describedBy,
}: {
  value: Language;
  change: (language: Language) => void;
  disabled?: boolean;
  describedBy?: string;
}) {
  return (
    <Select
      className="languagePicker"
      id="pref-language"
      aria-describedby={describedBy}
      aria-label={t("Sprache", "Language")}
      disabled={disabled}
      value={value}
      onChange={(_, data) => change(readLanguage(data.value))}
    >
      {Object.entries(languages).map(([id, name]) => (
        <option key={id} lang={id} value={id}>
          {name}
        </option>
      ))}
    </Select>
  );
}
