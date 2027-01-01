import assert from 'node:assert/strict';

export async function prepareOffline(page) {
  await page.locator('[data-action=offline]').tap();
  await page.locator('[data-offline=prepare]').tap();
  await page.locator('[data-offline=check]:enabled').waitFor({timeout:60000});
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  assert.match(await page.locator('#download-status').innerText(), /인터넷 없이/);
  await page.locator('.offline-dialog .modal-close').tap();
}
