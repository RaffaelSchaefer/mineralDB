// Handbook of Mineralogy, https://www.handbookofmineralogy.org/pdfs/{source}.pdf
type HandbookEntry = {
  source: string;
  density: string;
  cell: string;
  z: string;
  optics?: {
    color: string;
    streak?: string;
    transparency: string;
    lustre: string;
  };
};
export const handbook: Record<string, HandbookEntry> = {
  Q50769: {
    source: "pyrite",
    density: "5,018",
    cell: "a = 5,4179(11) Å",
    z: "4",
  },
  Q1057174: {
    source: "silver",
    density: "10,1–11,1",
    cell: "a = 4,0862 Å",
    z: "4",
    optics: {
      color: "silberweiß, grau bis schwarz anlaufend",
      streak: "silberweiß",
      transparency: "opak",
      lustre: "Metallglanz",
    },
  },
  Q898406: {
    source: "gold",
    density: "19,3",
    cell: "a = 4,0786 Å",
    z: "4",
    optics: {
      color: "goldgelb bis rötlich",
      transparency: "opak, außer in dünnsten Folien",
      lustre: "Metallglanz",
    },
  },
  Q583353: {
    source: "copper",
    density: "8,95",
    cell: "a = 3,615 Å",
    z: "4",
    optics: {
      color: "frisch blassrosa, später kupferrot",
      transparency: "opak",
      lustre: "Metallglanz",
    },
  },
  Q37559: {
    source: "galena",
    density: "7,58",
    cell: "a = 5,936 Å",
    z: "4",
  },
  Q181395: {
    source: "magnetite",
    density: "5,175",
    cell: "a = 8,3970(1) Å",
    z: "8",
  },
  Q105006: {
    source: "sphalerite",
    density: "3,9–4,1",
    cell: "a = 5,4060 Å",
    z: "4",
  },
  Q407335: {
    source: "cuprite",
    density: "6,14",
    cell: "a = 4,2685(1) Å",
    z: "2",
  },
  Q43010: {
    source: "quartz",
    density: "2,65",
    cell: "a = 4,9135(4) Å · c = 5,4050(2) Å",
    z: "3",
  },
  Q102151: {
    source: "fluorite",
    density: "3,175–3,184",
    cell: "a = 5,4626 Å",
    z: "4",
  },
  Q171917: {
    source: "calcite",
    density: "2,7102(2)",
    cell: "a = 4,9896(2) Å · c = 17,0610(11) Å",
    z: "6",
  },
  Q5314: {
    source: "halite",
    density: "2,168",
    cell: "a = 5,6404(1) Å",
    z: "4",
  },
};
