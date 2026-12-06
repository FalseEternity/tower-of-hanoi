const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { chromium } = require("playwright-core");

const site = "https://falseeternity.github.io/tower-of-hanoi/";
const evidence = process.env.HANOI_SCREENSHOTS;
const peg = (page, name) => page.locator('#board button[data-name="' + name + '"]');

async function checkAssets(request) {
  const files = [
    ["game.js", /javascript/],
    ["styles.css", /text\/css/],
    ["shiroko.css", /text\/css/],
    ["images/shiroko-background.jpg", /image\/jpeg/],
    ["images/hint-guide.jpg", /image\/jpeg/],
    ["images/victory.gif", /image\/gif/],
    ["images/victory-meme.jpg", /image\/jpeg/],
    ["images/timeout.jpg", /image\/jpeg/],
    ["audio/five-minutes.mp3", /^audio\/(?:mpeg|mp3)\b/i],
    ["audio/one-minute.mp3", /^audio\/(?:mpeg|mp3)\b/i],
  ];
  for (const [file, mimeType] of files) {
    const response = await request.get(new URL(file, site).href);
    assert.equal(response.status(), 200, file);
    assert.match(response.headers()["content-type"] || "", mimeType, file);
    assert.ok((await response.body()).length > 0, file);
    await response.dispose();
  }
  console.log("Public JavaScript, styles, five images and two audio tracks loaded.");
}

async function desktop(page) {
  await checkAssets(page.request);
  const durations = await page.evaluate(async () => {
    const decoder = new OfflineAudioContext(1, 1, 44100);
    const files = ["audio/five-minutes.mp3", "audio/one-minute.mp3"];
    return Promise.all(files.map(async file => {
      const response = await fetch(file);
      const track = await decoder.decodeAudioData(await response.arrayBuffer());
      return track.duration;
    }));
  });
  assert.ok(durations.every(seconds => seconds > 0));
  console.log("Chrome decoded both warning sounds. Durations in seconds:", durations);
  assert.equal(await page.locator("#time-left").innerText(), "20:00");
  assert.equal(await page.locator("#minimum-moves").innerText(), "7");
  assert.ok(await peg(page, "A").isDisabled());
  await page.locator("#start-challenge").click();
  await page.waitForFunction(() => document.querySelector("#time-left").textContent !== "20:00");

  const moves = ["AC", "AB", "CB", "AC", "BA", "BC", "AC"];
  for (const [index, [from, to]] of moves.entries()) {
    await peg(page, from).click();
    await peg(page, to).click();
    assert.equal(await page.locator("#move-count").innerText(), String(index + 1));
  }

  assert.equal(await page.locator("#move-history li").count(), 7);
  assert.deepEqual(await peg(page, "C").locator(".disk").allTextContents(), ["3", "2", "1"]);
  assert.ok(await peg(page, "A").isDisabled());
  assert.ok(await page.locator("#puzzle-victory[open]").isVisible());
  assert.equal(await page.locator("#victory-result").innerText(), "Your moves: 7. Minimum: 7.");
  await page.locator("#puzzle-victory img").evaluateAll(images => Promise.all(images.map(img => img.decode())));
  await page.screenshot({ path: path.join(evidence, "desktop-victory.png") });
  console.log("Desktop: seven legal moves, seven history entries, victory and its images verified.");

  // Advance the browser clock while keeping the victory dialog open.
  await page.clock.fastForward(15 * 60 * 1000);
  assert.ok(await page.locator("#warn-five").isVisible());
  await page.clock.fastForward(4 * 60 * 1000);
  assert.ok(await page.locator("#warn-one").isVisible());
  await page.clock.fastForward(60 * 1000);
  await page.locator("#challenge-summary[open]").waitFor();
  assert.equal(await page.locator("#time-left").innerText(), "00:00");
  assert.equal(await page.locator("#puzzle-victory[open]").count(), 0);
  assert.equal(await page.locator("#summary-puzzles").innerText(), "1");
  assert.equal(await page.locator("#summary-levels").innerText(), "3");
  assert.equal(await page.locator("#summary-moves").innerText(), "7");
  await page.locator("#challenge-summary img").evaluate(img => img.decode());
  await page.screenshot({ path: path.join(evidence, "desktop-timeout.png") });
  console.log("Clock advanced to timeout: final score reports one puzzle, 3 disks and 7 moves.");
}

async function mobile(page) {
  await page.locator("#difficulty").selectOption("4");
  assert.equal(await page.locator("#minimum-moves").innerText(), "15");
  await page.locator("#start-challenge").tap();
  await peg(page, "A").tap();
  await peg(page, "B").tap();
  assert.equal(await page.locator("#move-count").innerText(), "1");
  assert.deepEqual(await peg(page, "B").locator(".disk").allTextContents(), ["1"]);
  await page.locator("#hint").tap();
  assert.ok(await page.locator("#hint-panel").isVisible());
  assert.match(await page.locator(".hint-bubble").innerText(), /move disk 2 from A to C/i);
  await page.locator("#hint-panel img").evaluate(img => img.decode());
  await page.screenshot({ path: path.join(evidence, "mobile-hint.png"), fullPage: true });

  await peg(page, "A").tap();
  await peg(page, "B").tap();
  assert.match(await page.locator("#move-history li").last().innerText(), /Blocked/);
  assert.equal(await page.locator("#move-count").innerText(), "1");
  await page.locator("#undo").tap();
  assert.equal(await page.locator("#move-count").innerText(), "0");
  assert.deepEqual(await peg(page, "A").locator(".disk").allTextContents(), ["4", "3", "2", "1"]);
  console.log("Mobile viewport: selected 4 disks, moved by touch, read a hint, blocked an illegal move and undid the first move.");
}

async function checkInFreshBrowserContext(browser, label, options, check) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.setDefaultTimeout(12000);
  try {
    if (label === "desktop") await page.clock.install();
    const response = await page.goto(site, { waitUntil: "load" });
    assert.equal(response.status(), 200);
    assert.equal(page.url(), site);
    assert.equal(await page.title(), "Tower of Hanoi: The 20-Minute Challenge!");
    await check(page);
    assert.deepEqual(errors, [], "Browser reported a JavaScript error.");
  } catch (error) {
    if (errors.length) console.error(errors);
    await page.screenshot({ path: path.join(evidence, label + "-failure.png") }).catch(() => {});
    throw error;
  } finally {
    await context.close();
  }
}

async function main() {
  await fs.mkdir(evidence, { recursive: true });
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    console.log("Anonymous Chrome " + browser.version() + " visiting " + site);
    await checkInFreshBrowserContext(browser, "desktop", { viewport: { width: 1280, height: 900 } }, desktop);
    await checkInFreshBrowserContext(browser, "mobile", {
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    }, mobile);
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
