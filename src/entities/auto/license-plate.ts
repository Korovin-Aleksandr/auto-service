const cyrillicToLatinPlateMap: Record<string, string> = {
  А: 'A', В: 'B', Е: 'E', К: 'K', М: 'M', Н: 'H',
  О: 'O', Р: 'P', С: 'C', Т: 'T', У: 'Y', Х: 'X',
};

export const licensePlatePattern = /^[ABEKMHOPCTYX][0-9]{3}[ABEKMHOPCTYX]{2}[0-9]{2,3}$/;

export function normalizeLicensePlate(value: string) {
  return value
    .trim()
    .replace(/[\s-]+/g, '')
    .toUpperCase()
    .replace(/[АВЕКМНОРСТУХ]/g, (char) => cyrillicToLatinPlateMap[char] ?? char);
}
