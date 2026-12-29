// Schematische Kristallformen. Außenkanten, sichtbare Innenkanten, Seitenfläche.
const crystals: Record<string, string[]> = {
  kubisch: [
    "M12 2 21 7v10l-9 5-9-5V7Z",
    "M3 7l9 5 9-5M12 12v10",
    "M12 12l9-5v10l-9 5Z",
  ],
  tetragonal: [
    "M12 1 19 5v14l-7 4-7-4V5Z",
    "M5 5l7 4 7-4M12 9v14",
    "M12 9l7-4v14l-7 4Z",
  ],
  orthorhombisch: [
    "M8 3 22 8v9l-6 4-14-5V7Z",
    "M2 7l14 5 6-4M16 12v9",
    "M16 12l6-4v9l-6 4Z",
  ],
  trigonal: [
    "M9 3 22 6l-4 12-4 3-12-3L6 6Z",
    "M6 6l12 3 4-3M18 9l-4 12",
    "M18 9l4-3-4 12-4 3Z",
  ],
  hexagonal: [
    "M8 2h8l5 4v12l-5 4H8l-5-4V6Z",
    "M3 6l5 4h8l5-4M8 10v12M16 10v12",
    "M16 10l5-4v12l-5 4Z",
  ],
  monoklin: [
    "M15 2 22 6l-6 12-7 4-7-4 6-12Z",
    "M8 6l7 4 7-4M15 10 9 22",
    "M15 10l7-4-6 12-7 4Z",
  ],
  triklin: [
    "M12 2 22 5l-4 12-6 5-10-3L6 7Z",
    "M6 7l10 3 6-5M16 10l-4 12",
    "M16 10l6-5-4 12-6 5Z",
  ],
};

export const crystalSystems = [...Object.keys(crystals), "amorph"];

export function Crystal({ system }: { system: string }) {
  const shape = crystals[system];
  if (!shape) return null;
  return (
    <svg
      className="crystal"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth="1.45"
      strokeLinejoin="round"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d={shape[0]} fillOpacity=".08" />
      <path d={shape[1]} fill="none" />
      <path d={shape[2]} fillOpacity=".19" stroke="none" />
    </svg>
  );
}
