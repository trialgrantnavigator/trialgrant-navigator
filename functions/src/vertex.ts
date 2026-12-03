/**
 * Vertex AI Gemini client. Design doc §5.
 *
 * Replaces the AI Studio API key. Vertex authenticates with the function's own
 * service-account identity, so there is no Gemini credential anywhere: nothing
 * in `functions/.env`, nothing to leak, nothing to rotate. That removes the
 * single largest cost-exposure risk the §5.1 layers were built to contain — the
 * scenario where a key is lifted from a bundle or a scraped endpoint.
 *
 * Locally this uses Application Default Credentials (`gcloud auth
 * application-default login`). Deployed, it uses the runtime service account,
 * which needs `roles/aiplatform.user`.
 */

import { GoogleAuth } from 'google-auth-library';
import { GEMINI_MODEL, MATCH_TEMPERATURE, gcpProject, vertexLocation } from './config.js';

/** Momentary capacity rejections worth one retry; anything else fails fast. */
const RETRYABLE = new Set([429, 503]);

const auth = new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/cloud-platform'] });

export type ThinkingLevel = 'LOW' | 'MEDIUM' | 'HIGH';

export interface VertexGenerateResult {
  text: string;
  usage: Record<string, number>;
}

export class VertexError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

function endpoint(project: string, location: string, model: string): string {
  const host =
    location === 'global' ? 'aiplatform.googleapis.com' : `${location}-aiplatform.googleapis.com`;
  return `https://${host}/v1/projects/${project}/locations/${location}/publishers/google/models/${model}:generateContent`;
}

export async function generateMatch(
  systemInstruction: string,
  prompt: string,
  options: {
    /** Gemini 3 thinking level; unset keeps the model's default (MEDIUM). */
    thinkingLevel?: ThinkingLevel;
    /** Cancels the request, e.g. when a parallel call has already answered. */
    signal?: AbortSignal;
  } = {},
): Promise<VertexGenerateResult> {
  const project = gcpProject();
  const location = vertexLocation();
  const model = process.env.GEMINI_MODEL ?? GEMINI_MODEL;

  const client = await auth.getClient();
  // One retry on "busy" responses. Gemini on Vertex serves from shared capacity,
  // so a 429 is usually momentary contention rather than an exhausted quota —
  // and every failure here drops a patient to the non-AI ranking. A single
  // short, jittered retry recovers most of those without holding the request
  // anywhere near the client's 60s timeout.
  let response = await callOnce();
  if (RETRYABLE.has(response.status) && !options.signal?.aborted) {
    await new Promise((resolve) => setTimeout(resolve, 1000 + Math.random() * 1000));
    if (options.signal?.aborted) throw new VertexError('Vertex request cancelled', 0);
    response = await callOnce();
  }

  if (response.status < 200 || response.status >= 300) {
    throw new VertexError(`Vertex returned ${response.status}`, response.status);
  }

  return {
    text: response.data.candidates?.[0]?.content?.parts?.[0]?.text ?? '',
    usage: response.data.usageMetadata ?? {},
  };

  function callOnce() {
    return client.request<{
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      usageMetadata?: Record<string, number>;
    }>({
      url: endpoint(project, location, model),
      method: 'POST',
      data: {
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: MATCH_TEMPERATURE,
          ...(options.thinkingLevel ? { thinkingConfig: { thinkingLevel: options.thinkingLevel } } : {}),
        },
      },
      // Surface the status rather than throwing, so the caller can distinguish a
      // quota rejection from a malformed request.
      validateStatus: () => true,
      signal: options.signal,
    });
  }
}
