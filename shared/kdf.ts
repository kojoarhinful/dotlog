/**
 * PBKDF2-SHA256 rounds for the password verifier and the data key wrapper.
 * Both the browser and the Worker read these, so they cannot drift apart.
 */
export const DEFAULT_ITERATIONS = 600_000
export const MIN_ITERATIONS = 600_000
// one cap for the browser and the worker, low enough not to freeze the tab.
export const MAX_ITERATIONS = 2_000_000
export const SALT_BYTES = 16

export function validIterations(value: unknown): boolean {
  const count = typeof value === 'number' ? value : Number(value)
  return (
    Number.isInteger(count) &&
    count >= MIN_ITERATIONS &&
    count <= MAX_ITERATIONS
  )
}
