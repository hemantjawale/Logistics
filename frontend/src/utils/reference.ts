export function referenceId(value: string | { _id: string } | null | undefined): string { return typeof value === 'string' ? value : value?._id || '' }
