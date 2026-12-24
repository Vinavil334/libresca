import { unstable_rethrow } from 'next/navigation';

/**
 * The answer of a Server Action, or `fallback` when the call never gets one: no network,
 * a deploy in between, a server error. Left alone, the rejection would replace the whole
 * page with the error screen and lose what the person was writing. The redirects of an
 * action travel as errors too, and pass through.
 */
export async function attempt<T>(action: Promise<T>, fallback: NoInfer<T>): Promise<T> {
  try {
    return await action;
  } catch (error) {
    unstable_rethrow(error);
    return fallback;
  }
}
