// Розмірна сітка DUMKA: обхвати в сантиметрах, [від, до].
export const MEASURES = [["bust", "Груди"], ["waist", "Талія"], ["hips", "Стегна"]];
export const SIZE_CHART = [
  { size: "XS", bust: [82, 86], waist: [64, 68], hips: [86, 90] },
  { size: "S", bust: [86, 90], waist: [68, 72], hips: [90, 94] },
  { size: "M", bust: [90, 94], waist: [72, 76], hips: [94, 98] },
  { size: "L", bust: [94, 100], waist: [76, 80], hips: [98, 102] },
  { size: "XL", bust: [100, 104], waist: [80, 84], hips: [102, 106] },
  { size: "XXL", bust: [104, 108], waist: [84, 88], hips: [106, 110] },
  { size: "3XL", bust: [108, 112], waist: [88, 92], hips: [110, 114] },
];

// Найменший розмір, у який вміщаються всі введені мірки. null: нічого не введено, size: null: більше за сітку.
export function findSize(body) {
  const given = MEASURES.map(([key]) => [key, Number(body[key])]).filter(([, cm]) => cm >= 40 && cm <= 200);
  if (!given.length) return null;
  const each = given.map(([key, cm]) => SIZE_CHART.findIndex((row) => cm <= row[key][1]));
  if (each.includes(-1)) return { size: null, mixed: false };
  return { size: SIZE_CHART[Math.max(...each)].size, mixed: new Set(each).size > 1 };
}
