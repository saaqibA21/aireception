import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

/**
 * Helper script to sign into a secondary Google account once on your PC
 * and export base64 Playwright storageState for Render's GOOGLE_STORAGE_STATE_B64 env var.
 */
async function main() {
  const browser = await chromium.launch({ headless: false });
  const context = await browser.newContext();
  const page = await context.newPage();

  console.log('Opening Google Sign-In... Log into your bot Gmail account, then press Enter here.');
  await page.goto('https://accounts.google.com/');

  await new Promise((resolve) => {
    process.stdin.once('data', resolve);
  });

  const outPath = path.resolve('google-auth.json');
  await context.storageState({ path: outPath });
  const raw = await fs.readFile(outPath);
  console.log('\nCopy this value into Render -> Environment -> GOOGLE_STORAGE_STATE_B64:\n');
  console.log(raw.toString('base64'));

  await browser.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
