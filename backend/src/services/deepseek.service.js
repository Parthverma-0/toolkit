// Thin client for the DeepSeek chat API (OpenAI-compatible). Uses Node's built-in fetch, no SDK.
// Docs: https://api-docs.deepseek.com
const config = require('../config');
const ApiError = require('../utils/ApiError');

const isConfigured = () => Boolean(config.deepseek.apiKey);

const notConfigured = () => new ApiError(503, 'Report generation is not set up yet. Please try again later.')
  .withCode('AI_NOT_CONFIGURED');

// Turn an API failure into a message the founder can act on (details stay in the server log)
const apiError = (status, body) => {
  const message = body?.error?.message || '';
  console.error('[deepseek]', status, message);
  if (status === 401) {
    return new ApiError(503, 'Report generation is unavailable: the AI API key was rejected.').withCode('AI_KEY_REJECTED');
  }
  if (status === 402) {
    return new ApiError(503, 'Report generation is unavailable: the AI provider account has no balance.').withCode('AI_BILLING_REQUIRED');
  }
  if (status === 429) {
    return ApiError.tooMany('The report service is busy right now. Please try again in a few minutes.').withCode('AI_RATE_LIMITED');
  }
  return new ApiError(502, 'The report could not be generated. Please try again.').withCode('AI_FAILED');
};

/**
 * One chat completion.
 * @param {object} p
 * @param {string} p.system   system prompt
 * @param {string} p.user     user message (profile context + inputs, already flattened to text)
 * @param {boolean} [p.json]  ask for a JSON object response
 * @returns {Promise<{ text: string, model: string, finishReason: string, usage: object }>}
 */
async function generate({ system, user, json = false, temperature = 0.5 }) {
  if (!isConfigured()) throw notConfigured();

  const body = {
    model: config.deepseek.model,
    messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
    temperature,
    max_tokens: config.deepseek.maxTokens,
    stream: false,
    ...(json ? { response_format: { type: 'json_object' } } : {}),
  };

  let res;
  try {
    res = await fetch(`${config.deepseek.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.deepseek.apiKey}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(config.deepseek.timeoutMs),
    });
  } catch (err) {
    console.error('[deepseek] request failed', err.name, err.message);
    throw new ApiError(504, 'The report took too long to generate. Please try again.').withCode('AI_TIMEOUT');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw apiError(res.status, data);

  const choice = data.choices?.[0];
  const text = choice?.message?.content || '';
  if (!text) {
    console.error('[deepseek] empty answer', choice?.finish_reason, JSON.stringify(data.usage));
    throw new ApiError(502, 'The report could not be generated. Please try again.').withCode('AI_FAILED');
  }

  return { text, model: data.model || config.deepseek.model, finishReason: choice.finish_reason, usage: data.usage };
}

module.exports = { generate, isConfigured, notConfigured };
