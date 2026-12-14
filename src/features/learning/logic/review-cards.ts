export async function collectAllPages<T>(
  fetchPage: (offset: number, pageSize: number) => Promise<readonly T[]>,
  pageSize: number,
): Promise<T[]> {
  if (!Number.isInteger(pageSize) || pageSize < 1) {
    throw new RangeError('pageSize must be a positive integer')
  }

  const items: T[] = []

  for (let offset = 0; ; offset += pageSize) {
    const page = await fetchPage(offset, pageSize)
    items.push(...page)
    if (page.length < pageSize) return items
  }
}
