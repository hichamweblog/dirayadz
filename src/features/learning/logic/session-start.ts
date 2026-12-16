import { type ActionResult, actionFailure } from '#/lib/errors'

export async function requestSessionStart<T>(
  request: () => Promise<ActionResult<T>>,
): Promise<ActionResult<T>> {
  try {
    return await request()
  } catch (error) {
    return actionFailure(error)
  }
}
