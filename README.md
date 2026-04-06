# 📖 Story Generator MCP Server

An MCP (Model Context Protocol) server that generates AI-powered stories using **OpenAI GPT-4o**, optionally creates cover images with **DALL·E 3**, and exports beautiful **PDFs** — all in one deployable service.

Works with both **Claude** (via MCP protocol) and **ChatGPT** (via GPT Actions / OpenAI plugin).

---

## ✨ Features

| Feature | Details |
|---|---|
| 📝 Story Generation | Any genre, tone, or style via GPT-4o |
| 🎨 Cover Images | Optional DALL·E 3 cover art |
| 📄 PDF Export | Download URL + base64 |
| 🔌 Claude MCP | Works with Claude Desktop & any MCP client |
| 🤖 ChatGPT Actions | REST API + OpenAPI schema included |
| 🚀 Railway Ready | One-click deploy via GitHub |

---

## 🛠️ MCP Tools

| Tool | Description |
|---|---|
| `generate_story` | Generate a story from a prompt (optionally with image) |
| `generate_story_image` | Add a DALL·E 3 cover image to an existing story |
| `generate_story_pdf` | Export the story as a PDF (URL + base64) |
| `list_stories` | List all stories generated this session |

---

## 🚀 Deploy to Railway

### 1. Fork this repo on GitHub

Click **Fork** on this repository.

### 2. Create a new Railway project

1. Go to [railway.app](https://railway.app) and sign in
2. Click **New Project → Deploy from GitHub repo**
3. Select your forked repo
4. Railway will auto-detect the `Dockerfile`

### 3. Add environment variables

In Railway → your service → **Variables**, add:

```
OPENAI_API_KEY=sk-your-openai-key-here
```

Railway automatically sets `PORT` and `RAILWAY_PUBLIC_DOMAIN` — you don't need to configure those.

### 4. Deploy

Click **Deploy**. Your server will be live at:
```
https://your-app.up.railway.app
```

---

## 🔌 Connect to Claude Desktop

Add this to your Claude Desktop config file:

**Mac:** `~/Library/Application Support/Claude/claude_desktop_config.json`  
**Windows:** `%APPDATA%\Claude\claude_desktop_config.json`

```json
{
  "mcpServers": {
    "story-generator": {
      "command": "node",
      "args": ["/absolute/path/to/story-mcp-server/src/index.js"],
      "env": {
        "OPENAI_API_KEY": "sk-your-key-here"
      }
    }
  }
}
```

Restart Claude Desktop — you'll see the story tools available.

---

## 🤖 Connect to ChatGPT (GPT Actions)

1. Go to [platform.openai.com/gpts](https://platform.openai.com/gpts) and create a new GPT
2. Under **Actions**, click **Create new action**
3. Import from URL:
   ```
   https://your-app.up.railway.app/openapi.json
   ```
4. Save and publish your GPT

---

## 🧪 Test Locally

```bash
# Clone
git clone https://github.com/your-username/story-mcp-server
cd story-mcp-server

# Install
npm install

# Set up env
cp .env.example .env
# Edit .env and add your OPENAI_API_KEY

# Run
npm start
```

Then test the REST API:

```bash
# Generate a story
curl -X POST http://localhost:3000/api/generate_story \
  -H "Content-Type: application/json" \
  -d '{"prompt": "A detective cat who solves crimes in a magical city", "include_image": false}'

# Response includes story_id — use it to get the PDF:
curl -X POST http://localhost:3000/api/generate_story_pdf \
  -H "Content-Type: application/json" \
  -d '{"story_id": "your-story-id-here"}'
```

---

## 📁 Project Structure

```
story-mcp-server/
├── src/
│   ├── index.js      # MCP server + Express HTTP server
│   ├── openai.js     # GPT-4o story generation
│   ├── image.js      # DALL·E 3 image generation
│   ├── pdf.js        # PDFKit story PDF builder
│   └── store.js      # In-memory story store (1hr TTL)
├── Dockerfile
├── railway.json
├── package.json
├── .env.example
└── claude_desktop_config.example.json
```

---

## 🔐 Environment Variables

| Variable | Required | Description |
|---|---|---|
| `OPENAI_API_KEY` | ✅ Yes | OpenAI API key for GPT-4o and DALL·E 3 |
| `PORT` | Auto | Set by Railway automatically |
| `RAILWAY_PUBLIC_DOMAIN` | Auto | Set by Railway automatically |

---

## 📝 Example Prompts

- `"A bedtime story about a brave little firefly who is afraid of the dark"`
- `"A noir thriller set in 1940s Tokyo involving a stolen samurai sword"`
- `"An educational story for kids about how volcanoes work"`
- `"A short horror story about a house that remembers every family who lived in it"`
- `"A funny adventure where a group of office supplies go on strike"`

---

## ⚠️ Notes

- Stories and PDFs are stored **in-memory** and expire after **1 hour**
- DALL·E 3 image URLs from OpenAI expire after **1 hour** — the base64 copy is permanent
- For production use with persistent storage, replace `src/store.js` with a Redis or database backend

---

## 📄 License

MIT
"# story_test" 
