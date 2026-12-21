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

function countLabel(n: number) {
  return number(n) + (n === 1 ? " Stufe" : " Stufen");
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
        {countLabel(country.count)} in {country.name}
      </Button>
    );
  }
  const action = {
    title: "Alle Stufen dieses Fundorts in der Sammlung öffnen",
    onClick: () => related(place),
    children: countLabel(place.count) + " anzeigen",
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
              "aria-label": "Stufen nach Fundort oder Land anzeigen",
              title: "Fundort oder Land wählen",
            }}
          />
        )}
      </MenuTrigger>
      <MenuPopover className="placeChoices">
        <MenuList>
          <MenuItem
            icon={<Location16Regular />}
            secondaryContent={countLabel(place.count)}
            onClick={action.onClick}
          >
            Dieser Fundort
          </MenuItem>
          <MenuItem
            icon={<Globe16Regular />}
            secondaryContent={countLabel(country.count)}
            onClick={() => related(country.name)}
          >
            {country.name}
          </MenuItem>
        </MenuList>
      </MenuPopover>
    </Menu>
  );
}
