// Reading a ground into the field's two maps. In a file of its own, with nothing imported, so a worker can do it
// off the page's thread without carrying the rest of the library.

const clamp01 = (v) => Math.min(1, Math.max(0, v));

/** Rows from..to of the height map and the map of what grows where (stored toroidally by world cell & mask). */
export function bakeRows({ heightAt, paint, extentMin, texel, extentRes }, heights, map, from, to) {
  const mask = extentRes - 1;
  for (let j = from; j < to; j++) {
    const z = extentMin[1] + (j + 0.5) * texel;
    const wj = Math.floor(z) & mask;
    for (let i = 0; i < extentRes; i++) {
      const x = extentMin[0] + (i + 0.5) * texel;
      const wi = Math.floor(x) & mask;
      const k = wi + wj * extentRes;
      heights[k] = heightAt(x, z);
      const p = paint(x, z);
      map[k * 4] = Math.round(255 * clamp01(p.dry ?? 0.3));
      map[k * 4 + 1] = Math.round(255 * clamp01(p.growth ?? 1));
      map[k * 4 + 2] = Math.round(255 * clamp01(p.wet ?? 0));
      map[k * 4 + 3] = Math.round(255 * clamp01(p.flowers ?? 0));
    }
  }
}
