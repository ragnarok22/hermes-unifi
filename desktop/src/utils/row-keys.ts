export function keyedRows<T>(rows: T[], rowKey: (row: T) => string): Array<[string, T]> {
  const occurrences = new Map<string, number>()
  return rows.map((row) => {
    const id = rowKey(row)
    // Projected records can lack an ID or share the same visible fields.
    const occurrence = occurrences.get(id) ?? 0
    occurrences.set(id, occurrence + 1)
    return [JSON.stringify([id, occurrence]), row]
  })
}
