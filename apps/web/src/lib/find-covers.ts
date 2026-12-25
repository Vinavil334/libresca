/**
 * Asks for the covers of the works on screen (`POST /api/v1/covers/works`). A missing cover
 * is no error for the reader, who sees the generated one: any failure is an empty answer.
 */
export async function findCovers(workIds: string[], signal: AbortSignal): Promise<Record<string, string>> {
  try {
    const response = await fetch('/api/v1/covers/works', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workIds }),
      signal,
    });
    if (!response.ok) return {};
    return ((await response.json()) as { covers: Record<string, string> }).covers;
  } catch {
    return {};
  }
}
