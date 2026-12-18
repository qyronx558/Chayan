export function logAndReturn<T>(context: string, fallback: T): (error: unknown) => T {
  return (error) => {
    console.error(`[${context}] failed, continuing with a fallback:`, error)
    return fallback
  }
}
