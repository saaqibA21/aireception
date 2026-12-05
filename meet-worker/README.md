# KuralDesk Google Meet Worker (Render Docker Service)

Self-hosted Playwright + PulseAudio + Gemini Live worker that lets **Meera AI** join Google Meet links without requiring Recall.ai or a corporate domain email.

## Deploy on Render
1. Push this repo to GitHub.
2. In **Render Dashboard -> New -> Blueprint** (or **New Web Service -> Docker**):
   - Root / Docker Context: `meet-worker` (or use root `render.yaml` Blueprint).
   - Recommended Plan: **Starter** (Chromium + PulseAudio + Node uses ~400-550 MB RAM; Free tier 512 MB may run out of memory during active WebRTC calls).
3. Add these Environment Variables in **Render**:
   - `GEMINI_API_KEY` = your Gemini API key
   - `GEMINI_LIVE_MODEL` = `gemini-4-live`
   - `MEET_WORKER_SECRET` = a long random secret string (e.g. `openssl rand -hex 24`)
   - `PUBLIC_APP_URL` = your Vercel URL (e.g. `https://your-app.vercel.app`)
   - *(Optional, if Google Meet blocks guest joins)* `GOOGLE_STORAGE_STATE_B64` = base64 Playwright session from `npm run save-google-auth`
4. In **Vercel -> Project Settings -> Environment Variables**, add:
   - `MEET_WORKER_URL` = your Render service URL (e.g. `https://kuraldesk-meet-worker.onrender.com`)
   - `MEET_WORKER_SECRET` = the **same** secret string from Render
   - *(Optional)* `MEET_ADMIN_KEY` = passcode required on the website UI before dispatching a Meet bot
5. Redeploy Vercel — the badge on your site will change to **Meet Bot Ready (Render)**!
