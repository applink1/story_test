import OpenAI from "openai";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

/**
 * Generate a story using GPT-4o.
 * Returns { title, content, summary }
 */
export async function generateStory(prompt) {
  const systemPrompt = `You are a world-class storyteller who can write in any genre, style, or tone.
When given a story prompt, you produce:
1. A compelling title
2. A well-structured story with a clear beginning, middle, and end
3. A short 1-2 sentence summary suitable for an image generation prompt

Respond ONLY with a valid JSON object in this exact format (no markdown, no code fences):
{
  "title": "Story Title Here",
  "content": "Full story text here...",
  "summary": "Short visual summary for image generation."
}`;

  const response = await openai.chat.completions.create({
    model: "gpt-4o",
    messages: [
      { role: "system", content: systemPrompt },
      {
        role: "user",
        content: `Write a story based on this prompt: ${prompt}`,
      },
    ],
    temperature: 0.9,
    max_tokens: 2000,
    response_format: { type: "json_object" },
  });

  const raw = response.choices[0].message.content;
  let parsed;

  try {
    parsed = JSON.parse(raw);
  } catch {
    // Fallback: extract manually if JSON parsing fails
    parsed = {
      title: "Untitled Story",
      content: raw,
      summary: prompt.slice(0, 200),
    };
  }

  if (!parsed.title || !parsed.content) {
    throw new Error("GPT-4o returned an unexpected story format.");
  }

  return {
    title: parsed.title,
    content: parsed.content,
    summary: parsed.summary || parsed.content.slice(0, 200),
  };
}
