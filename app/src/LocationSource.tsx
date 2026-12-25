import { t } from "./i18n.ts";
import { Link } from "@fluentui/react-components";
import { Open16Regular } from "@fluentui/react-icons";
import { request, type Notice } from "./api";

export function LocationSource({
  url,
  notify,
}: {
  url: string;
  notify: Notice;
}) {
  const label = url.startsWith("https://www.wikidata.org/")
    ? "Wikidata"
    : url.startsWith("https://www.geonames.org/")
      ? "GeoNames"
      : url.startsWith("https://www.openstreetmap.org/")
        ? "OpenStreetMap"
        : t("Quelle", "Source");
  const open = t(
    `${label} im Standardbrowser öffnen`,
    `Open ${label} in the default browser`,
  );
  return (
    <Link
      type="button"
      className="locationSource"
      title={open + "\n" + url}
      aria-label={open}
      onClick={() =>
        request("openLocationSource", { url }).catch((e) =>
          notify(String(e), true),
        )
      }
    >
      {label}
      <Open16Regular />
    </Link>
  );
}
