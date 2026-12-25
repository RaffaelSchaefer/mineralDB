import { Marker, type Map as MapLibre } from "maplibre-gl";
import { number } from "./api";
import { t } from "./i18n.ts";
import { specimens } from "./PlaceResults";
import {
  displayPosition,
  layoutPins,
  pinSize,
  type MapPoint,
} from "./mapPoints";

// HTML markers keep counts legible without map fonts and are keyboard buttons.
export function showMarkers(
  map: MapLibre,
  points: MapPoint[],
  open: (points: MapPoint[]) => void,
) {
  const markers: Marker[] = [];
  function clear() {
    for (const marker of markers) marker.remove();
    markers.length = 0;
  }
  function draw() {
    clear();
    const { clientWidth: width, clientHeight: height } = map.getContainer();
    const center = map.getCenter().lng;
    const project = (pos: MapPoint["position"]) =>
      map.project(displayPosition(pos, center));
    const visible = points.filter((p) => {
      const { x, y } = project(p.position);
      return x >= -80 && y >= -80 && x < width + 80 && y < height + 80;
    });
    const pins = layoutPins(visible, project, map.getZoom());
    const boxes = pins.map(({ x, y, count }) => {
      const r = pinSize(count) / 2 + 3;
      return { left: x - r, top: y - r, right: x + r, bottom: y + r };
    });
    for (const pin of pins) {
      const first = pin.points[0];
      const single = pin.points.length === 1;
      const title = single
        ? first.name
        : pin.points.map((p) => p.name).join(" · ");
      const el = document.createElement("button");
      el.type = "button";
      el.className =
        "pin" +
        (pin.points.every((p) => p.exact) ? " precise" : "") +
        (single ? "" : " combined");
      el.title =
        title +
        " · " +
        specimens(pin.count) +
        (pin.points.some((p) => !p.exact)
          ? t(" · ungefähre Lage", " · approximate position")
          : "");
      el.setAttribute("aria-label", el.title);
      el.style.width = el.style.height = pinSize(pin.count) + "px";
      el.textContent = number(pin.count);
      el.addEventListener("click", (event) => {
        event.stopPropagation();
        open(pin.points);
      });
      const marker = new Marker({ element: el, offset: pin.offset })
        .setLngLat(displayPosition(first.position, center))
        .addTo(map);
      markers.push(marker);
      if (!single || first.exact || pin.count < 400) continue;
      // Only label a region when its name fits beside the circle.
      const label = document.createElement("span");
      label.textContent = first.name;
      el.appendChild(label);
      const w = label.offsetWidth;
      for (const side of [1, -1]) {
        const left =
          pin.x + side * (pinSize(pin.count) / 2 + 4) - (side < 0 ? w : 0);
        const right = left + w,
          top = pin.y - 9,
          bottom = pin.y + 9;
        if (
          left < 2 ||
          right > width - 2 ||
          boxes.some(
            (b) =>
              b.left < right &&
              b.right > left &&
              b.top < bottom &&
              b.bottom > top,
          )
        )
          continue;
        label.style[side === 1 ? "left" : "right"] = "calc(100% + 6px)";
        boxes.push({ left, right, top, bottom });
        break;
      }
      if (!label.style.left && !label.style.right) label.remove();
    }
  }
  draw();
  map.on("moveend", draw);
  map.on("resize", draw);
  return () => {
    map.off("moveend", draw);
    map.off("resize", draw);
    clear();
  };
}
