import {HttpError, jsonResponse} from './http';

/** The part of the Workers AI binding that is used here. */
export interface AiBinding {
  run(
    model: string,
    input: Record<string, unknown>,
    options?: {gateway?: {id: string}}
  ): Promise<unknown>;
}

/** Cloudflare creates this AI Gateway on the first call, so there is nothing to set up. */
const gateway = {id: 'default'};

/** Small, inexpensive and hosted by Cloudflare: enough to prove the connection. */
export const CHECK_MODEL = '@cf/zai-org/glm-4.7-flash';

interface TextResult {
  response?: string;
  choices?: Array<{message?: {content?: string | null}}>;
}

/** POST /api/models/check asks one model for one word. Returns null for any other request. */
export async function handleModels(request: Request, ai?: AiBinding): Promise<Response | null> {
  const {pathname} = new URL(request.url);
  if (pathname !== '/api/models/check' || request.method !== 'POST') return null;
  // Models always run on Cloudflare, so an app with local storage has no binding.
  if (!ai) throw new HttpError(503, 'models-not-configured');

  let result: TextResult;
  try {
    result = (await ai.run(
      CHECK_MODEL,
      {messages: [{role: 'user', content: 'Reply with the single word: ready'}], max_tokens: 1024},
      {gateway}
    )) as TextResult;
  } catch (error) {
    console.error('Model call failed', error);
    throw new HttpError(502, 'model-call-failed');
  }
  const reply = (result.choices?.[0]?.message?.content ?? result.response ?? '').trim();
  if (!reply) throw new HttpError(502, 'model-reply-empty');
  return jsonResponse({model: CHECK_MODEL, reply});
}
