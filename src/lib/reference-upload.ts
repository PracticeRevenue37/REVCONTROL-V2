/** Reject reference lists before optional mappings can reinterpret them as staff. */
export function isLeieReference(rows: string[][]): boolean {
  return rows.slice(0, 25).some((row) => {
    const headers = new Set(
      row.map((cell) =>
        cell
          .trim()
          .toUpperCase()
          .replace(/[\s_]+/g, ""),
      ),
    );
    return ["LASTNAME", "FIRSTNAME", "EXCLTYPE", "EXCLDATE"].every((header) => headers.has(header));
  });
}
