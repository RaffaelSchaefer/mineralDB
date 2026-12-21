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
        : "Quelle";
  return (
    <Link
      type="button"
      className="locationSource"
      title={label + " im Standardbrowser öffnen\n" + url}
      aria-label={label + " im Standardbrowser öffnen"}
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
