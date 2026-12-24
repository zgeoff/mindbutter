// Rows of plain values as columns padded to the widest value, under the names of their fields.
export function formatTable(rows: readonly object[]): string {
  const [first] = rows;

  if (first === undefined) {
    return '(none)';
  }

  const names = Object.keys(first);

  const cells = [
    names,
    ...rows.map((row) => {
      const values = new Map(Object.entries(row));

      return names.map((name) => formatCell(values.get(name)));
    }),
  ];

  const widths = names.map((_name, column) =>
    Math.max(...cells.map((line) => line[column]?.length ?? 0)),
  );

  return cells
    .map((line) =>
      line
        .map((cell, column) => cell.padEnd(widths[column] ?? 0))
        .join('  ')
        .trimEnd(),
    )
    .join('\n');
}

function formatCell(value: unknown): string {
  if (value === null || value === undefined) {
    return '-';
  }

  return typeof value === 'object' ? JSON.stringify(value) : String(value);
}
