# KuralDesk AI — Multilingual AI Voice Receptionist (Tamil / English / Malayalam)

Product website with an **embedded live voice demo** and **Book a Demo** lead capture, engineered for **Vercel** deployment with strict **API key isolation & abuse protection**.

## Architecture & API Safety
- **Zero API Key Exposure**: `GEMINI_API_KEY` stays strictly in server environment variables and is never sent to the browser.
- **Single-Use Ephemeral Tokens**: When a visitor clicks **Start Live Demo Call**, `POST /api/live-token` mints a single-use (`uses: 1`), 5-minute ephemeral token locked on the server via `liveConnectConstraints` (fixing the model, receptionist prompt, VAD tuning, and clinic tools).
- **Direct Low-Latency Voice Streaming**: The browser connects directly to Google's constrained Live endpoint (`BidiGenerateContentConstrained`) over WebSocket — compatible with **Vercel Serverless Functions** (no stateful WebSocket proxy required on Vercel).
- **Abuse & Origin Protection**:
  - Per-IP sliding-window rate limiting on `/api/live-token`, `/api/demo-requests`, and `/api/clinic/tool`.
  - Same-origin / allowed-host validation blocking cross-origin scraping.
  - Honeypot anti-bot field on the **Book a Demo** form.
  - Security headers (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Permissions-Policy: microphone=(self)`).

## Local Development
1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and set `GEMINI_API_KEY`:
   ```bash
   copy .env.example .env
   ```
3. Run the server:
   ```bash
   npm start
   ```
4. Open `http://localhost:3000`.

## Deploying to Vercel
1. Push this repository to GitHub (`.env` and `data/` are gitignored).
2. Import the project into **Vercel** (Framework Preset: **Other**).
3. In **Vercel Project Settings -> Environment Variables**, add:
   - `GEMINI_API_KEY` = your Gemini API key
   - `GEMINI_LIVE_MODEL` = `gemini-4-live`
   - *(Optional)* `KV_REST_API_URL` & `KV_REST_API_TOKEN` (Upstash Redis / Vercel KV) to persist demo leads and clinic appointments across serverless cold starts.
   - *(Optional)* `DEMO_WEBHOOK_URL` to forward **Book a Demo** submissions to Slack/Discord/CRM.
4. Deploy — `vercel.json` serves `public/` on Vercel's CDN and routes `/api/*` to `api/index.js`.
