import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
const [base, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--mute-audio'] });
const blocked = new Set();
const open = async (context) => {
  await context.route('**/*', (route) => {
    const request = route.request();
    if (request.url().startsWith(base) && request.method() === 'GET') return route.continue();
    blocked.add(`${request.method()} ${new URL(request.url()).host}`);
    return route.abort();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  page.on('pageerror', (error) => console.log('PAGE ERROR', error.message));
  await page.goto(base);
  return page;
};
const phone = { viewport: { width: 390, height: 700 }, deviceScaleFactor: 2, permissions: ['clipboard-read', 'clipboard-write'] };
const add = async (page, text) => {
  await page.getByLabel('Add items').fill(text);
  await page.getByLabel('Add items').press('Enter');
  await page.waitForTimeout(400);
};
const labels = (page) => page.locator('.item-label').evaluateAll((all) => all.map((item) => item.value));

const songs = await open(await browser.newContext(phone));
await add(songs, "Bohemian Rhapsody - 5:55\nSomebody to Love - 4:56\nDon't Stop Me Now - 3:29");
console.log('song list with lengths:', await labels(songs));
await songs.screenshot({ path: `${out}/songs.png` });

const friend = await open(await browser.newContext(phone));
await add(friend, '# Friend\nx\ny');
await friend.getByRole('button', { name: 'Start sorting' }).click();
await friend.locator('.faceoff').waitFor();
await friend.waitForTimeout(400);
await friend.keyboard.press('ArrowLeft');
await friend.waitForURL(/done/);
await friend.getByRole('button', { name: 'More', exact: true }).click();
await friend.getByRole('menuitem', { name: /friends to sort/ }).click();
const link = (await friend.evaluate(() => navigator.clipboard.readText())).replace(/^.*#/, `${base}#`);

const mine = await open(await browser.newContext(phone));
await add(mine, '# Summer trip\nKyoto\nNara\nKobe\nOsaka');
await mine.goto(link);
await mine.waitForTimeout(600);
console.log("after a friend's link, list in the editor:", await labels(mine));
await mine.screenshot({ path: `${out}/link.png` });
const back = mine.getByRole('button', { name: 'Bring it back' });
console.log('own list can be brought back:', (await back.count()) > 0);
if (await back.count()) {
  await back.click();
  await mine.waitForTimeout(300);
  console.log('after "Bring it back":', await labels(mine));
}
console.log('blocked:', [...blocked]);
await browser.close();
