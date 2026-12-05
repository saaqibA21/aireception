import { spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

/**
 * Helper script to sign into a spare Google account once on your PC
 * and export base64 Playwright storageState for Render's GOOGLE_STORAGE_STATE_B64 env var.
 */
async function launchBrowser() {
  const common = {
    headless: false,
    ignoreDefaultArgs: ['--enable-automation'],
    args: ['--disable-blink-features=AutomationControlled'],
  };

  for (const channel of ['chrome', 'msedge', undefined]) {
    try {
      return await chromium.launch(channel ? { ...common, channel } : common);
    } catch {
      // Try next browser channel
    }
  }
  throw new Error('Could not launch Chrome, Edge, or Chromium.');
}

async function main() {
  const browser = await launchBrowser();
  const context = await browser.newContext();
  const page = await context.newPage();

  console.log('\n1. Chrome just opened Google Sign-In.');
  console.log('2. Sign into a spare @gmail.com account (do NOT use your main account if avoidable).');
  console.log('3. Once signed in and you see your Google Account home page, come back here and press ENTER.\n');

  await page.goto('https://accounts.google.com/');

  await new Promise((resolve) => {
    process.stdin.resume();
    process.stdin.once('data', resolve);
  });

  const outJsonPath = path.resolve('google-auth.json');
  const outB64Path = path.resolve('google-auth.b64.txt');
  await context.storageState({ path: outJsonPath });
  const raw = await fs.readFile(outJsonPath);
  const b64 = raw.toString('base64');
  await fs.writeFile(outB64Path, b64, 'utf8');

  if (process.platform === 'win32') {
    spawnSync('clip', { input: b64, encoding: 'utf8' });
    console.log('\nCopied GOOGLE_STORAGE_STATE_B64 directly to your Windows clipboard!');
  }

  console.log(`Also saved locally (gitignored) to: ${outB64Path}`);
  console.log('Now paste it into Render -> Environment -> GOOGLE_STORAGE_STATE_B64 and redeploy.\n');

  await browser.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
