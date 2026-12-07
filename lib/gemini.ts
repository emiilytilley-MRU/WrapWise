const MODELS = ["gemini-3.5-flash", "gemini-3.5-flash-lite"];
const CALL_TIMEOUT_MS = 20000; // give up on one try after 20 seconds

// The exact shape Gemini must answer in (Gemini's "structured output").
// With a schema, Gemini can't skip fields, add extra ones, or pick values outside an enum list.
export type Schema = {
  type: "OBJECT" | "ARRAY" | "STRING" | "INTEGER" | "NUMBER" | "BOOLEAN";
  properties?: Record<string, Schema>;
  required?: string[];
  items?: Schema;
  enum?: string[];
  maxItems?: number;
};

// Small helpers so each agent's answer shape is easy to read
export const s = {
  str: (): Schema => ({ type: "STRING" }),
  int: (): Schema => ({ type: "INTEGER" }),
  bool: (): Schema => ({ type: "BOOLEAN" }),
  oneOf: (values: readonly string[]): Schema => ({ type: "STRING", enum: [...values] }),
  list: (items: Schema, maxItems?: number): Schema => ({ type: "ARRAY", items, ...(maxItems ? { maxItems } : {}) }),
  obj: (properties: Record<string, Schema>): Schema => ({
    type: "OBJECT",
    properties,
    required: Object.keys(properties),
  }),
};

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

type Options = { fast: boolean; schema?: Schema };

async function callModel(model: string, prompt: string, key: string, { fast, schema }: Options) {
  const generationConfig: Record<string, unknown> = { responseMimeType: "application/json" };
  // Less "thinking" = much faster answers for simple tasks
  if (fast) generationConfig.thinkingConfig = { thinkingLevel: "low" };
  if (schema) generationConfig.responseSchema = schema;

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig }),
        signal: AbortSignal.timeout(CALL_TIMEOUT_MS),
      }
    );
    const data = await res.json();
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 504, data: { error: { message: "Gemini took too long to answer" } } };
  }
}

export async function askGemini(prompt: string, schema?: Schema) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("Missing GEMINI_API_KEY in .env.local");

  let lastError = "Gemini request failed";
  let lastStatus = 0;
  const options: Options = { fast: true, schema };

  for (const model of MODELS) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      let result = await callModel(model, prompt, key, options);

      // If this model doesn't accept a setting, drop it and try again:
      // first the speed setting, then the answer shape (the prompt still describes the shape)
      if (!result.ok && result.status === 400 && options.fast) {
        options.fast = false;
        result = await callModel(model, prompt, key, options);
      }
      if (!result.ok && result.status === 400 && options.schema) {
        options.schema = undefined;
        result = await callModel(model, prompt, key, options);
      }

      if (result.ok) {
        const parts = result.data.candidates?.[0]?.content?.parts ?? [];
        const text = parts
          .filter((p: { text?: string; thought?: boolean }) => p.text && !p.thought)
          .map((p: { text: string }) => p.text)
          .join("");
        if (!text) throw new Error("Gemini returned no answer");
        return JSON.parse(text);
      }

      lastError = result.data.error?.message ?? lastError;
      lastStatus = result.status;

      // Busy, rate-limited or too slow: wait a moment, try again, then use the backup model
      if ([429, 500, 503, 504].includes(result.status)) {
        await wait(1000 * attempt);
        continue;
      }

      // Any other error (like a bad key) won't fix itself, so stop
      throw new Error(lastError);
    }
  }

  // Rate limit (too many requests this minute): wait as long as Google asks (up to 20 seconds),
  // then try the backup model once more, so a busy moment is a short wait instead of an error
  if (lastStatus === 429) {
    const asked = Number(lastError.match(/retry in ([\d.]+)s/i)?.[1] ?? 10);
    await wait(Math.min(20, Math.max(3, asked)) * 1000);
    const result = await callModel(MODELS[MODELS.length - 1], prompt, key, options);
    if (result.ok) {
      const parts = result.data.candidates?.[0]?.content?.parts ?? [];
      const text = parts
        .filter((p: { text?: string; thought?: boolean }) => p.text && !p.thought)
        .map((p: { text: string }) => p.text)
        .join("");
      if (text) return JSON.parse(text);
    }
    lastError = result.data.error?.message ?? lastError;
  }

  throw new Error(lastError);
}
