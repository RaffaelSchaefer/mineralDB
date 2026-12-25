import { t } from "./i18n.ts";
import {
  Button,
  Menu,
  MenuItem,
  MenuList,
  MenuPopover,
  MenuTrigger,
  SplitButton,
} from "@fluentui/react-components";
import { Globe16Regular, Location16Regular } from "@fluentui/react-icons";
import { number, type Place } from "./api";
import type { Country } from "./countries";

export function specimens(n: number) {
  return (
    number(n) +
    (n === 1 ? t(" Stufe", " specimen") : t(" Stufen", " specimens"))
  );
}

export function localities(n: number) {
  return (
    number(n) +
    (n === 1 ? t(" Fundort", " locality") : t(" Fundorte", " localities"))
  );
}

export function showSpecimens(n: number) {
  const count = specimens(n);
  return t(count + " anzeigen", "Show " + count);
}

// Ein Klick führt zur Fundstelle. Nur wenn das Land weitere Treffer hat,
// ist eine zweite Auswahl sinnvoll.
export function PlaceResults({
  place,
  country,
  related,
}: {
  place?: Place;
  country?: Country;
  related: (target: Place | string) => void;
}) {
  if (!place) {
    if (!country) return null;
    return (
      <Button icon={<Globe16Regular />} onClick={() => related(country.name)}>
        {specimens(country.count)} in {country.name}
      </Button>
    );
  }
  const action = {
    title: t(
      "Alle Stufen dieses Fundorts in der Sammlung öffnen",
      "Open all specimens from this locality in the collection",
    ),
    onClick: () => related(place),
    children: showSpecimens(place.count),
  };
  if (!country || country.count === place.count)
    return <Button icon={<Location16Regular />} {...action} />;
  return (
    <Menu positioning="below-start">
      <MenuTrigger disableButtonEnhancement>
        {(props) => (
          <SplitButton
            icon={<Location16Regular />}
            primaryActionButton={action}
            menuButton={{
              ...props,
              "aria-label": t(
                "Stufen nach Fundort oder Land anzeigen",
                "Show specimens by locality or country",
              ),
              title: t(
                "Fundort oder Land wählen",
                "Choose locality or country",
              ),
            }}
          />
        )}
      </MenuTrigger>
      <MenuPopover className="placeChoices">
        <MenuList>
          <MenuItem
            icon={<Location16Regular />}
            secondaryContent={specimens(place.count)}
            onClick={action.onClick}
          >
            {t("Dieser Fundort", "This locality")}
          </MenuItem>
          <MenuItem
            icon={<Globe16Regular />}
            secondaryContent={specimens(country.count)}
            onClick={() => related(country.name)}
          >
            {country.name}
          </MenuItem>
        </MenuList>
      </MenuPopover>
    </Menu>
  );
}
