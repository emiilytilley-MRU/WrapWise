const MODELS = ["gemini-3.5-flash", "gemini-3.5-flash-lite"];
const CALL_TIMEOUT_MS = 20000; // give up on one try after 20 seconds

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function callModel(model: string, prompt: string, key: string, fast: boolean) {
  const generationConfig: Record<string, unknown> = { responseMimeType: "application/json" };
  // Less "thinking" = much faster answers for simple tasks
  if (fast) generationConfig.thinkingConfig = { thinkingLevel: "low" };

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

export async function askGemini(prompt: string) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("Missing GEMINI_API_KEY in .env.local");

  let lastError = "Gemini request failed";
  let fast = true;

  for (const model of MODELS) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      let result = await callModel(model, prompt, key, fast);

      // If this model doesn't accept the speed setting, try again without it
      if (!result.ok && result.status === 400 && fast) {
        fast = false;
        result = await callModel(model, prompt, key, false);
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

      // Busy, rate-limited or too slow: wait a moment, try again, then use the backup model
      if ([429, 500, 503, 504].includes(result.status)) {
        await wait(1000 * attempt);
        continue;
      }

      // Any other error (like a bad key) won't fix itself, so stop
      throw new Error(lastError);
    }
  }

  throw new Error(lastError);
}
