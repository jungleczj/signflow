function lengthInInches(feet: string, inches: string) {
  if (
    !/^\d{0,6}$/.test(feet) ||
    (inches && !/^(?:\d{1,2}(?:\.\d{1,4})?|\.\d{1,4})$/.test(inches)) ||
    Number(inches) >= 12
  )
    return null;
  return Number(feet) * 12 + Number(inches);
}

export function signArea([ftW, inW, ftH, inH]: [
  string,
  string,
  string,
  string,
]) {
  const width = lengthInInches(ftW.trim(), inW.trim());
  const height = lengthInInches(ftH.trim(), inH.trim());
  if (!width || !height) return null;
  const sqIn = width * height;
  return { sqIn, sqFt: sqIn / 144, sqM: sqIn * 0.0254 ** 2 };
}
