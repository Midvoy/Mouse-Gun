const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');

const role = process.argv[2];
const roomFile = path.join(process.env.RUNNER_TEMP, 'room.txt');
async function main() {
  const browser = await chromium.launch({channel: 'chrome'});
  const page = await browser.newPage();
  // Emit candidate types and state only, so failed checks are diagnosable without logging player addresses.
  await page.addInitScript(() => {
    const PeerConnection = window.RTCPeerConnection;
    window.RTCPeerConnection = class extends PeerConnection {
      constructor(...args) {
        super(...args);
        this.addEventListener('icecandidate', e => {
          if (e.candidate) console.info('test ICE:', e.candidate.type, e.candidate.protocol);
        });
        this.addEventListener('iceconnectionstatechange', () => console.info('test ICE:', this.iceConnectionState));
      }
    };
  });
  page.on('console', msg => { if (msg.text().startsWith('test ICE:')) console.log(msg.text()); });
  try {
    await page.goto('https://midvoy.github.io/Mouse-Gun/', {waitUntil: 'domcontentloaded'});
    if (role === 'host') {
      await page.locator('#create').click();
      await page.locator('#invite').waitFor({state: 'visible'});
      const code = await page.locator('#addr').textContent();
      assert.match(code, /^[A-HJ-NP-Z2-9]{8}$/);
      fs.writeFileSync(roomFile, code);
    } else {
      await page.getByRole('button', {name: /狙击枪/}).click();
      await page.locator('#join').click();
      await page.getByLabel('房间码', {exact: true}).fill(fs.readFileSync(roomFile, 'utf8').trim());
      await page.getByRole('button', {name: '加入房间', exact: true}).click();
    }
    await page.locator('#ready:enabled').click({timeout: role === 'host' ? 140000 : 40000});
    console.log(role, 'connected and ready');
    await page.locator('#field.playing').waitFor({timeout: 30000});
    if (role === 'guest') {
      assert.equal(await page.locator('#ammo1').textContent(), '3 / 3');
      const rect = await page.locator('#field').boundingBox();
      await page.mouse.click(rect.x + rect.width * .76, rect.y + rect.height * .54);
    }
    await page.waitForFunction(() => document.querySelector('#ammo1').textContent === '2 / 3', null, {timeout: 10000});
    console.log(role, 'observed remote shot and authoritative ammo update');
    // Let the other browser see the last snapshot before either tab closes.
    await new Promise(resolve => setTimeout(resolve, 1200));
  } catch (error) {
    console.log('Game status:', await page.locator('#room-info').textContent(), await page.locator('#toast').textContent());
    throw error;
  } finally {
    await browser.close();
  }
}
main().then(() => {
  if (role === 'host') fs.writeFileSync(path.join(process.env.RUNNER_TEMP, 'host.done'), 'pass');
}).catch(error => {
  if (role === 'host') fs.writeFileSync(path.join(process.env.RUNNER_TEMP, 'host.done'), 'fail');
  console.error(error.message);
  process.exitCode = 1;
});
