import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import express from "express";
import { randomUUID } from "crypto";
import { generateStory } from "./openai.js";
import { generateImage } from "./image.js";
import { buildStoryPDF } from "./pdf.js";
import { storyStore } from "./store.js";
import "dotenv/config";

// ─── Helper: build a fresh McpServer with all tools registered ───────────────
// We create one per session (stateful) or reuse one (stateless).
// For mcp-remote compatibility we use stateless mode (sessionIdGenerator: undefined)

function createMcpServer() {
  const server = new McpServer({
    name: "story-generator",
    version: "1.0.0",
  });

  // ── Tool: generate_story ──────────────────────────────────────────────────
  server.tool(
    "generate_story",
    "Generate a creative story of any genre based on a prompt. Returns the full story text and a story ID.",
    {
      prompt: z
        .string()
        .describe(
          "Describe the story you want — genre, characters, setting, mood, length, etc."
        ),
      include_image: z
        .boolean()
        .optional()
        .default(false)
        .describe("Set to true to also generate a DALL·E 3 cover image."),
    },
    async ({ prompt, include_image }) => {
      try {
        const story = await generateStory(prompt);

        let imageUrl = null;
        let imageBase64 = null;
        if (include_image) {
          const img = await generateImage(story.title, story.summary);
          imageUrl = img.url;
          imageBase64 = img.base64;
        }

        const entry = storyStore.save({
          title: story.title,
          content: story.content,
          summary: story.summary,
          imageUrl,
          imageBase64,
          prompt,
        });

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  story_id: entry.id,
                  title: story.title,
                  story: story.content,
                  image_url: imageUrl ?? "No image generated",
                  pdf_hint:
                    "Use generate_story_pdf with this story_id to get the PDF.",
                },
                null,
                2
              ),
            },
          ],
        };
      } catch (err) {
        return {
          content: [{ type: "text", text: `Error: ${err.message}` }],
          isError: true,
        };
      }
    }
  );

  // ── Tool: generate_story_image ────────────────────────────────────────────
  server.tool(
    "generate_story_image",
    "Generate a DALL·E 3 cover image for an existing story. Requires a story_id from generate_story.",
    {
      story_id: z.string().describe("The story_id from generate_story."),
    },
    async ({ story_id }) => {
      try {
        const entry = storyStore.get(story_id);
        if (!entry)
          return {
            content: [{ type: "text", text: `Story not found: ${story_id}` }],
            isError: true,
          };

        const img = await generateImage(entry.title, entry.summary);
        storyStore.update(story_id, {
          imageUrl: img.url,
          imageBase64: img.base64,
        });

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                { story_id, image_url: img.url },
                null,
                2
              ),
            },
          ],
        };
      } catch (err) {
        return {
          content: [{ type: "text", text: `Error: ${err.message}` }],
          isError: true,
        };
      }
    }
  );

  // ── Tool: generate_story_pdf ──────────────────────────────────────────────
  server.tool(
    "generate_story_pdf",
    "Export a story as a beautifully formatted PDF. Returns a download URL and base64-encoded PDF.",
    {
      story_id: z.string().describe("The story_id from generate_story."),
      include_image: z
        .boolean()
        .optional()
        .default(true)
        .describe("Include the cover image in the PDF if one was generated."),
    },
    async ({ story_id, include_image }) => {
      try {
        const entry = storyStore.get(story_id);
        if (!entry)
          return {
            content: [{ type: "text", text: `Story not found: ${story_id}` }],
            isError: true,
          };

        const BASE_URL = process.env.RAILWAY_PUBLIC_DOMAIN
          ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`
          : `http://localhost:${process.env.PORT || 3000}`;

        const { base64, downloadUrl } = await buildStoryPDF(
          entry,
          include_image,
          BASE_URL
        );

        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  story_id,
                  title: entry.title,
                  download_url: downloadUrl,
                  base64_pdf: base64,
                },
                null,
                2
              ),
            },
          ],
        };
      } catch (err) {
        return {
          content: [{ type: "text", text: `Error: ${err.message}` }],
          isError: true,
        };
      }
    }
  );

  // ── Tool: list_stories ────────────────────────────────────────────────────
  server.tool(
    "list_stories",
    "List all stories generated in the current session.",
    {},
    async () => {
      const stories = storyStore.list();
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              stories.map((s) => ({
                id: s.id,
                title: s.title,
                has_image: !!s.imageUrl,
                created_at: s.createdAt,
              })),
              null,
              2
            ),
          },
        ],
      };
    }
  );

  return server;
}

// ─── Express App ──────────────────────────────────────────────────────────────

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 3000;
const BASE_URL = process.env.RAILWAY_PUBLIC_DOMAIN
  ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`
  : `http://localhost:${PORT}`;

// ── /mcp — MCP Streamable HTTP endpoint (used by mcp-remote / Claude Desktop) ─
// Stateless: each POST spins up a fresh transport+server pair.
// This is what mcp-remote connects to.
app.all("/mcp", async (req, res) => {
  try {
    const server = createMcpServer();
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined, // stateless mode — required for mcp-remote
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    console.error("MCP transport error:", err);
    if (!res.headersSent) {
      res.status(500).json({ error: "MCP error", details: err.message });
    }
  }
});

// ── Health check (Railway uses this) ─────────────────────────────────────────
app.get("/", (req, res) => {
  res.json({
    name: "Story MCP Server",
    version: "1.0.0",
    status: "running",
    mcp_endpoint: `${BASE_URL}/mcp`,
    tools: [
      "generate_story",
      "generate_story_image",
      "generate_story_pdf",
      "list_stories",
    ],
    docs: `${BASE_URL}/openapi.json`,
  });
});

// ── PDF download endpoint ─────────────────────────────────────────────────────
app.get("/pdf/:story_id", (req, res) => {
  const entry = storyStore.get(req.params.story_id);
  if (!entry || !entry.pdfBuffer) {
    return res
      .status(404)
      .json({ error: "PDF not found. Call generate_story_pdf first." });
  }
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="${entry.title.replace(/[^a-z0-9]/gi, "_")}.pdf"`
  );
  res.send(entry.pdfBuffer);
});

// ── OpenAPI schema (ChatGPT Actions) ─────────────────────────────────────────
app.get("/openapi.json", (req, res) => {
  res.json(buildOpenAPISchema(BASE_URL));
});

// ── ChatGPT plugin manifest ───────────────────────────────────────────────────
app.get("/.well-known/ai-plugin.json", (req, res) => {
  res.json({
    schema_version: "v1",
    name_for_human: "Story Generator",
    name_for_model: "story_generator",
    description_for_human:
      "Generate creative stories with images and PDF export.",
    description_for_model:
      "Generate stories of any genre, optionally with a cover image, and export as PDF.",
    auth: { type: "none" },
    api: { type: "openapi", url: `${BASE_URL}/openapi.json` },
    contact_email: "support@example.com",
    legal_info_url: `${BASE_URL}/legal`,
  });
});

// ── REST endpoints (ChatGPT GPT Actions) ─────────────────────────────────────

app.post("/api/generate_story", async (req, res) => {
  const { prompt, include_image = false } = req.body;
  if (!prompt) return res.status(400).json({ error: "prompt is required" });
  try {
    const story = await generateStory(prompt);
    let imageUrl = null, imageBase64 = null;
    if (include_image) {
      const img = await generateImage(story.title, story.summary);
      imageUrl = img.url;
      imageBase64 = img.base64;
    }
    const entry = storyStore.save({
      title: story.title,
      content: story.content,
      summary: story.summary,
      imageUrl,
      imageBase64,
      prompt,
    });
    res.json({ story_id: entry.id, title: story.title, story: story.content, image_url: imageUrl });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/generate_story_image", async (req, res) => {
  const { story_id } = req.body;
  const entry = storyStore.get(story_id);
  if (!entry) return res.status(404).json({ error: "Story not found" });
  try {
    const img = await generateImage(entry.title, entry.summary);
    storyStore.update(story_id, { imageUrl: img.url, imageBase64: img.base64 });
    res.json({ story_id, image_url: img.url });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/api/generate_story_pdf", async (req, res) => {
  const { story_id, include_image = true } = req.body;
  const entry = storyStore.get(story_id);
  if (!entry) return res.status(404).json({ error: "Story not found" });
  try {
    const { base64, downloadUrl } = await buildStoryPDF(entry, include_image, BASE_URL);
    res.json({ story_id, title: entry.title, download_url: downloadUrl, base64_pdf: base64 });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/list_stories", (req, res) => {
  res.json(
    storyStore.list().map((s) => ({
      id: s.id,
      title: s.title,
      has_image: !!s.imageUrl,
      created_at: s.createdAt,
    }))
  );
});

// ─── Start HTTP Server ────────────────────────────────────────────────────────

await new Promise((resolve) => {
  app.listen(PORT, () => {
    console.log(`🚀 Story MCP server running on port ${PORT}`);
    console.log(`🔌 MCP endpoint: ${BASE_URL}/mcp`);
    console.log(`📖 Docs: ${BASE_URL}/openapi.json`);
    resolve();
  });
});

// ─── Local stdio transport (only when NOT on Railway) ────────────────────────

const isRailway =
  !!process.env.RAILWAY_ENVIRONMENT || !!process.env.RAILWAY_PUBLIC_DOMAIN;

if (!isRailway) {
  const stdioServer = createMcpServer();
  const transport = new StdioServerTransport();
  await stdioServer.connect(transport);
  console.error("✅ MCP stdio transport connected (local mode)");
} else {
  console.log("☁️  Railway mode — use /mcp endpoint with mcp-remote");
}

// ─── OpenAPI Schema ───────────────────────────────────────────────────────────

function buildOpenAPISchema(baseUrl) {
  return {
    openapi: "3.1.0",
    info: {
      title: "Story Generator API",
      description: "Generate AI-powered stories with images and PDF export",
      version: "1.0.0",
    },
    servers: [{ url: baseUrl }],
    paths: {
      "/api/generate_story": {
        post: {
          operationId: "generateStory",
          summary: "Generate a story",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["prompt"],
                  properties: {
                    prompt: { type: "string" },
                    include_image: { type: "boolean", default: false },
                  },
                },
              },
            },
          },
          responses: {
            "200": {
              description: "Story generated",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      story_id: { type: "string" },
                      title: { type: "string" },
                      story: { type: "string" },
                      image_url: { type: "string", nullable: true },
                    },
                  },
                },
              },
            },
          },
        },
      },
      "/api/generate_story_image": {
        post: {
          operationId: "generateStoryImage",
          summary: "Generate a cover image for a story",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["story_id"],
                  properties: { story_id: { type: "string" } },
                },
              },
            },
          },
          responses: {
            "200": {
              description: "Image generated",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      story_id: { type: "string" },
                      image_url: { type: "string" },
                    },
                  },
                },
              },
            },
          },
        },
      },
      "/api/generate_story_pdf": {
        post: {
          operationId: "generateStoryPDF",
          summary: "Generate a PDF of a story",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["story_id"],
                  properties: {
                    story_id: { type: "string" },
                    include_image: { type: "boolean", default: true },
                  },
                },
              },
            },
          },
          responses: {
            "200": {
              description: "PDF generated",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      story_id: { type: "string" },
                      title: { type: "string" },
                      download_url: { type: "string" },
                      base64_pdf: { type: "string" },
                    },
                  },
                },
              },
            },
          },
        },
      },
      "/api/list_stories": {
        get: {
          operationId: "listStories",
          summary: "List all generated stories",
          responses: {
            "200": {
              description: "List of stories",
              content: {
                "application/json": {
                  schema: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        id: { type: "string" },
                        title: { type: "string" },
                        has_image: { type: "boolean" },
                        created_at: { type: "string" },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  };
}
