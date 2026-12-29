import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const addItems = async (page: Page, text: string) => {
  const box = page.getByLabel('Add items');
  await box.fill(text);
  await box.press('Enter');
};
const labels = (page: Page) =>
  page
    .locator('.item-label')
    .evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value));
const picks = async (page: Page) =>
  Number((await page.locator('.sorter-stats').textContent())?.match(/Pick (\d+)/)?.[1]) - 1;
const start = async (page: Page, count = 12) => {
  await page.goto('./');
  await addItems(page, Array.from({ length: count }, (_, i) => `Item ${i + 1}`).join('\n'));
  await page.getByRole('button', { name: 'Start sorting' }).click();
  await page.locator('.faceoff').waitFor();
};
const pickOnce = async (page: Page) => {
  const before = await picks(page);
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => picks(page)).toBe(before + 1);
};

const friendLink = async (page: Page) => {
  await page.goto('./');
  await addItems(page, '# Friend\nx\ny');
  await page.getByRole('button', { name: 'Start sorting' }).click();
  await page.locator('.faceoff').waitFor();
  await page.keyboard.press('ArrowLeft');
  await page.waitForURL(/#\/done\//);
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: 'More', exact: true }).click();
  await page.getByRole('menuitem', { name: /friends to sort/ }).click();
  return page.evaluate(() => navigator.clipboard.readText());
};

test('a list from a link sets my own list aside', async ({ page, browser }) => {
  const friend = await browser.newContext();
  const link = await friendLink(await friend.newPage());
  await friend.close();

  await page.goto('./');
  await addItems(page, '# Mine\na\nb\nc');
  await page.goto(link);
  await expect(page.getByLabel('Ranking name')).toHaveValue('Friend');
  await expect(page.locator('.note')).toContainText('Your earlier list Mine (3 items)');
  await page.reload();
  await page.getByRole('button', { name: 'Bring it back' }).click();
  expect(await labels(page)).toEqual(['a', 'b', 'c']);
  await expect(page.locator('.note')).toContainText('Friend');
});

test('undo after remove keeps what was added since', async ({ page }) => {
  await page.goto('./');
  await addItems(page, 'a\nb\nc');
  await page.getByRole('button', { name: 'Remove a' }).click();
  const box = page.getByLabel('Add items');
  await box.fill('new song');
  const undo = page.locator('.toast-action').elementHandle();
  await (await undo)!.evaluate((button) => {
    const area = document.querySelector<HTMLTextAreaElement>('[aria-label="Add items"]')!;
    area.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    (button as HTMLButtonElement).click();
  });
  await expect.poll(() => labels(page)).toEqual(['a', 'b', 'c', 'new song']);
});

test('two tabs with the same ranking keep all picks', async ({ page, context }) => {
  await start(page);
  const second = await context.newPage();
  await second.goto(page.url());
  await second.locator('.faceoff').waitFor();
  for (let i = 0; i < 6; i++) await pickOnce(page);
  await expect.poll(() => picks(second)).toBe(6);
  await pickOnce(second);
  await expect.poll(() => picks(page)).toBe(7);
});

test('a double tap decides one pair only', async ({ page }) => {
  await start(page);
  await page.waitForTimeout(300);
  await page.locator('.side-left .side-pick').dblclick();
  await page.waitForTimeout(500);
  expect(await picks(page)).toBe(1);
});

test('a ranking deleted while it is open stays deleted', async ({ page }) => {
  await start(page, 5);
  await page.getByRole('button', { name: /rankings/i }).click();
  await page.getByRole('button', { name: /^Delete / }).click();
  await expect(page.getByText('Name this ranking')).toBeHidden();
  await expect(page).toHaveURL(/#\/$/);
  await page.reload();
  expect(await page.evaluate(() => localStorage.getItem('sa:sessions'))).toBe('[]');
});

test('without space the list stays in the editor and says why', async ({ page }) => {
  await page.goto('./');
  await addItems(page, 'a\nb\nc');
  await page.evaluate(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key: string, text: string) {
      if (key.startsWith('sa:session:')) throw new DOMException('full', 'QuotaExceededError');
      set.call(this, key, text);
    };
  });
  await page.getByRole('button', { name: 'Start sorting' }).click();
  await expect(page.locator('.toast')).toContainText('No space left in this browser');
  expect(await labels(page)).toEqual(['a', 'b', 'c']);
});

test('a playlist says how many of its videos are missing', async ({ page }) => {
  await page.route('https://www.youtube.com/iframe_api', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `window.YT = { Player: class {
        constructor(_, { events }) { setTimeout(() => events.onReady(), 0); }
        getPlaylist() { return ['aaaaaaaaaaa', 'bbbbbbbbbbb', 'ccccccccccc']; }
        destroy() {}
      } }; window.onYouTubeIframeAPIReady();`
    })
  );
  await page.route(/oembed|noembed/, (route) => {
    const url = decodeURIComponent(route.request().url());
    if (url.includes('bbbbbbbbbbb')) return route.fulfill({ status: 401, body: 'Unauthorized' });
    return route.fulfill({
      json: { title: url.includes('list=') ? 'My mix' : `Song ${url.slice(-3)}` }
    });
  });
  await page.goto('./');
  await addItems(page, 'https://www.youtube.com/playlist?list=PL1234567890abcdef');
  await expect(page.getByText('Added 2 videos from My mix. 1 left out')).toBeVisible();
  await page.waitForTimeout(4000);
  await expect(page.getByText('Paste the link again to retry')).toBeVisible();
  expect(await labels(page)).toHaveLength(2);
});

test('the CSV says that it is UTF-8, so that Excel reads Japanese names', async ({ page }) => {
  await page.goto('./');
  await addItems(page, '# 旅行\n京都\n奈良');
  await page.getByRole('button', { name: 'Start sorting' }).click();
  await page.locator('.faceoff').waitFor();
  await page.keyboard.press('ArrowLeft');
  await page.waitForURL(/#\/done\//);
  await page.getByRole('button', { name: 'More', exact: true }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: 'Download CSV' }).click();
  const bytes = await readFile((await (await download).path())!);
  expect([...bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  expect(bytes.toString('utf8')).toContain('京都');
});
