import OpenAI from "openai";
import fetch from "node-fetch";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

/**
 * Generate a story cover image using DALL·E 3.
 * Returns { url, base64 }
 */
export async function generateImage(title, summary) {
  const imagePrompt = buildImagePrompt(title, summary);

  const response = await openai.images.generate({
    model: "dall-e-3",
    prompt: imagePrompt,
    n: 1,
    size: "1024x1024",
    quality: "standard",
    response_format: "url",
  });

  const imageUrl = response.data[0].url;

  // Download image and convert to base64 for embedding in PDF
  const base64 = await urlToBase64(imageUrl);

  return { url: imageUrl, base64 };
}

/**
 * Build a rich, safe image prompt for DALL·E 3
 */
function buildImagePrompt(title, summary) {
  return (
    `Create a beautiful, cinematic book cover illustration for a story titled "${title}". ` +
    `The story is about: ${summary}. ` +
    `Style: dramatic lighting, richly detailed, painterly, suitable for a professional book cover. ` +
    `No text, no letters, no words in the image.`
  );
}

/**
 * Download an image URL and return as base64 string
 */
async function urlToBase64(url) {
  try {
    const res = await fetch(url);
    const buffer = await res.buffer();
    return buffer.toString("base64");
  } catch {
    return null;
  }
}
