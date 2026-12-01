// The other player opens a disposable room on the live site and presses Ready.
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
async function main() {
  const code = process.env.TEST_ROOM;
  assert.match(code, /^[A-HJ-NP-Z2-9]{8}$/);
  const browser = await chromium.launch({channel: 'chrome'});
  const page = await browser.newPage();
  try {
    await page.goto('https://midvoy.github.io/Mouse-Gun/', {waitUntil: 'domcontentloaded'});
    await page.getByRole('button', {name: /狙击枪/}).click();
    await page.locator('#join').click();
    await page.getByLabel('房间码', {exact: true}).fill(code);
    await page.getByRole('button', {name: '加入房间', exact: true}).click();
    await page.locator('#ready:enabled').click({timeout: 35000});
    console.log('Connected from runner and marked guest ready.');
    await page.locator('#field.playing').waitFor({timeout: 85000});
    assert.equal(await page.locator('#ammo1').textContent(), '3 / 3');
    const rect = await page.locator('#field').boundingBox();
    await page.mouse.click(rect.x + rect.width * .76, rect.y + rect.height * .54);
    await page.waitForFunction(() => document.querySelector('#ammo1').textContent === '2 / 3', {timeout: 10000});
    console.log('Remote guest entered the match, fired and received the authoritative ammo update.');
  } catch (error) {
    console.log('Game status:', await page.locator('#room-info').textContent(), await page.locator('#toast').textContent());
    throw error;
  } finally {
    await browser.close();
  }
}
main().catch(error => {console.error(error.message); process.exitCode = 1;});
