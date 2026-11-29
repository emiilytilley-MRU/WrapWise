const MODELS = ["gemini-3.5-flash", "gemini-3.5-flash-lite"];

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function callModel(model: string, prompt: string, key: string) {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: "application/json" },
      }),
    }
  );
  const data = await res.json();
  return { ok: res.ok, status: res.status, data };
}

export async function askGemini(prompt: string) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("Missing GEMINI_API_KEY in .env.local");

  let lastError = "Gemini request failed";

  for (const model of MODELS) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      const { ok, status, data } = await callModel(model, prompt, key);

      if (ok) {
        const parts = data.candidates?.[0]?.content?.parts ?? [];
        const text = parts
          .filter((p: { text?: string; thought?: boolean }) => p.text && !p.thought)
          .map((p: { text: string }) => p.text)
          .join("");
        if (!text) throw new Error("Gemini returned no answer");
        return JSON.parse(text);
      }

      lastError = data.error?.message ?? lastError;

      // Busy or rate-limited: wait and try again, then move to the backup model
      if (status === 503 || status === 429 || status === 500) {
        await wait(1500 * attempt);
        continue;
      }

      // Any other error (like a bad key) won't fix itself, so stop
      throw new Error(lastError);
    }
  }

  throw new Error(lastError);
}