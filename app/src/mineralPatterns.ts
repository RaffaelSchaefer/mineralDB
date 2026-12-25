// Handbook of Mineralogy, https://www.handbookofmineralogy.org/pdfs/{source}.pdf
// R in % von 400 bis 700 nm in 20-nm-Schritten. Keine Interpolation fehlender
// Messreihen. Pulverdiffraktion an synthetischen Proben: die sieben
// publizierten Linien [Netzebenenabstand in Å, relative Intensität].
export type Pattern = {
  source: string;
  density: string;
  cell: string;
  z: string;
  reflection?: number[];
  lines: [number, number][];
  optics?: {
    color: string;
    streak?: string;
    transparency: string;
    lustre: string;
  };
};
export const patterns: Record<string, Pattern> = {
  Q50769: {
    source: "pyrite",
    density: "5,018",
    cell: "a = 5,4179(11) Å",
    z: "4",
    reflection: [
      38.2, 40.5, 42.8, 45.5, 48.5, 51, 52.6, 53.8, 54.6, 55, 55.2, 55.5, 56,
      56.4, 56.8, 57,
    ],
    lines: [
      [1.6332, 100],
      [2.7088, 85],
      [2.4281, 65],
      [2.2118, 50],
      [1.9155, 40],
      [3.128, 35],
      [1.4479, 25],
    ],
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
    reflection: [
      83.4, 84.5, 86, 87.7, 89.1, 90.5, 91.8, 93, 93.5, 93.7, 94, 94.4, 94.7,
      95.2, 95.6, 96,
    ],
    lines: [
      [2.359, 100],
      [2.044, 40],
      [1.231, 26],
      [1.445, 25],
      [0.9375, 15],
      [1.8341, 13],
      [0.9137, 12],
    ],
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
    reflection: [
      36.8, 36.8, 36.4, 36.1, 36.7, 45.3, 62.5, 75, 82.2, 86.8, 89.7, 91.9,
      93.3, 94.1, 94.8, 95.3,
    ],
    lines: [
      [2.355, 100],
      [2.039, 52],
      [1.23, 36],
      [1.442, 32],
      [0.9357, 23],
      [0.8325, 23],
      [0.912, 22],
    ],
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
    reflection: [
      45, 47.9, 51.3, 54.4, 56.9, 58.9, 60.5, 63, 70.5, 86.1, 95.9, 98.4, 98.7,
      98.7, 98.7, 98.7,
    ],
    lines: [
      [2.088, 100],
      [1.808, 46],
      [1.278, 20],
      [1.09, 17],
      [0.8293, 9],
      [0.8083, 8],
      [1.0436, 5],
    ],
  },
  Q37559: {
    source: "galena",
    density: "7,58",
    cell: "a = 5,936 Å",
    z: "4",
    reflection: [
      51.9, 50.5, 49.1, 47.7, 46.6, 45.4, 44.4, 43.7, 43.1, 42.8, 42.7, 42.7,
      42.8, 42.9, 42.9, 42.6,
    ],
    lines: [
      [2.969, 100],
      [3.429, 84],
      [2.099, 57],
      [1.79, 35],
      [1.327, 17],
      [1.714, 16],
      [1.484, 10],
    ],
  },
  Q181395: {
    source: "magnetite",
    density: "5,175",
    cell: "a = 8,3970(1) Å",
    z: "8",
    reflection: [
      22.3, 21.8, 21.3, 20.8, 20.5, 20.3, 20.3, 20.4, 20.5, 20.6, 20.6, 20.7,
      20.8, 20.9, 21, 21.2,
    ],
    lines: [
      [2.532, 100],
      [1.485, 40],
      [2.967, 30],
      [1.616, 30],
      [2.099, 20],
      [1.093, 12],
      [1.715, 10],
    ],
  },
  Q105006: {
    source: "sphalerite",
    density: "3,9–4,1",
    cell: "a = 5,4060 Å",
    z: "4",
    reflection: [
      19.6, 19, 18.3, 17.9, 17.5, 17.2, 16.9, 16.7, 16.5, 16.4, 16.3, 16.2,
      16.1, 16, 15.9, 15.8,
    ],
    lines: [
      [3.123, 100],
      [1.912, 51],
      [1.561, 30],
      [2.705, 10],
      [1.24, 9],
      [1.1034, 9],
      [1.351, 6],
    ],
  },
  Q407335: {
    source: "cuprite",
    density: "6,14",
    cell: "a = 4,2685(1) Å",
    z: "2",
    reflection: [
      32.1, 32.2, 32.3, 31.7, 30.4, 28.8, 27.5, 26.3, 25.5, 24.8, 24.4, 23.9,
      23.6, 23.4, 23.2, 23.1,
    ],
    lines: [
      [2.465, 100],
      [2.135, 37],
      [1.51, 27],
      [1.287, 17],
      [3.02, 9],
      [1.233, 4],
      [0.9795, 4],
    ],
  },
  Q43010: {
    source: "quartz",
    density: "2,65",
    cell: "a = 4,9135(4) Å · c = 5,4050(2) Å",
    z: "3",
    lines: [
      [3.342, 100],
      [4.257, 22],
      [1.8179, 14],
      [1.5418, 9],
      [2.457, 8],
      [2.282, 8],
      [1.3718, 8],
    ],
  },
  Q102151: {
    source: "fluorite",
    density: "3,175–3,184",
    cell: "a = 5,4626 Å",
    z: "4",
    lines: [
      [1.931, 100],
      [3.153, 94],
      [1.647, 35],
      [1.115, 16],
      [1.366, 12],
      [1.253, 10],
      [0.8637, 9],
    ],
  },
  Q171917: {
    source: "calcite",
    density: "2,7102(2)",
    cell: "a = 4,9896(2) Å · c = 17,0610(11) Å",
    z: "6",
    lines: [
      [3.035, 100],
      [2.285, 18],
      [2.095, 18],
      [1.913, 17],
      [1.875, 17],
      [2.495, 14],
      [3.86, 12],
    ],
  },
  Q5314: {
    source: "halite",
    density: "2,168",
    cell: "a = 5,6404(1) Å",
    z: "4",
    lines: [
      [2.821, 100],
      [1.994, 55],
      [1.628, 15],
      [3.258, 13],
      [1.261, 11],
      [1.1515, 7],
      [1.41, 6],
    ],
  },
};
