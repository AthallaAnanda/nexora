import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const upstream = new URL("https://walbox.teasted.com/preview/#overview");
const local = new URL(process.argv[2] ?? "http://localhost:3000/preview/#overview");
const screenshotDir = new URL("../docs/design-references/", import.meta.url);
const widths = [1440, 768, 390];
const routes = [
  "tasks", "inbox", "ai", "projects", "board", "timeline", "calendar",
  "members", "reports", "project/p0", "tasks/t2", "member/sarah/assign",
];

function heading(page, name) {
  return page.getByRole("heading", { name, exact: true });
}

function button(page, name) {
  return page.getByRole("button", { name, exact: true });
}

async function capture(page, path) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.allSettled([...document.images].map(image => image.decode()));
  });
  return page.screenshot({ path, fullPage: Boolean(path), animations: "disabled" });
}

async function openPage(browser, url, width) {
  const page = await browser.newPage({
    viewport: { width, height: 1000 },
    timezoneId: "UTC",
    locale: "en-US",
    reducedMotion: "reduce",
  });
  const failures = [];
  page.setDefaultTimeout(10_000);
  page.on("pageerror", error => failures.push(error.message));
  page.on("response", response => {
    if (response.status() >= 400) failures.push(`${response.status()} ${response.url()}`);
  });
  await page.route("**/*", route => {
    const request = route.request();
    if (request.method() === "GET" && new URL(request.url()).origin === url.origin) {
      return route.continue();
    }
    failures.push(`Unexpected request to ${request.url()}`);
    return route.abort();
  });
  await page.clock.setFixedTime(new Date("2026-12-23T12:00:00Z"));
  await page.goto(url.href);
  await heading(page, "Overview").waitFor();
  await page.getByText("Atlas QA passed all 24 checks", { exact: true }).waitFor();
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let offset = 500; offset < height; offset += 500) {
    await page.evaluate(y => window.scrollTo(0, y), offset);
    await page.waitForTimeout(150);
  }
  await page.getByText("Most active: Brian · 14 tasks", { exact: true }).waitFor();
  await page.getByText("Portfolio health", { exact: true }).waitFor();
  await page.getByText("Milestones", { exact: true }).waitFor();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForFunction(() => window.scrollY === 0);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1000);
  return { page, failures };
}

async function compareState(reference, replica, label, selector = "main") {
  const [expected, received] = await Promise.all([
    reference.locator(selector).innerText(),
    replica.locator(selector).innerText(),
  ]);
  assert.equal(received, expected, `${label} content differs`);
}

async function verifyRoutes(reference, replica) {
  for (const route of routes) {
    await Promise.all([reference, replica].map(async page => {
      const url = new URL(page.url());
      url.hash = route;
      await page.goto(url.href);
      await page.reload({ waitUntil: "networkidle" });
      await page.locator("main h1").first().waitFor();
    }));
    await compareState(reference, replica, `#${route}`);
  }
  console.log(`Matched content on ${routes.length} dashboard routes`);
}

async function verifyInteraction(pages, label, action) {
  await Promise.all(pages.map(action));
  await compareState(...pages, label);
  console.log(`Matched ${label.toLowerCase()}`);
}

async function verifyOverview(pages, width) {
  if (width < 1024) {
    await verifyInteraction(pages, "Mobile menu", async page => {
      await button(page, "Open menu").click();
      await page.locator('aside a[href="#projects"]').waitFor();
      await page.locator('aside a[href="#projects"]').click();
      await heading(page, "All projects").waitFor();
      assert.equal(new URL(page.url()).hash, "#projects");
    });
    return;
  }

  await verifyInteraction(pages, "Global search", async page => {
    const field = page.getByRole("combobox", { name: "Search", exact: true });
    await field.click();
    await field.fill("Atlas");
    const results = page.locator("#walbox-search-results");
    await results.getByText("Project · 31 tasks · Jessica Walsh", { exact: true }).waitFor();
    await page.keyboard.press("Escape");
    await results.waitFor({ state: "hidden" });
  });

  await verifyInteraction(pages, "Sidebar toggle", async page => {
    const initialWidth = (await page.locator("aside").boundingBox()).width;
    await button(page, "Collapse sidebar").click();
    await page.waitForFunction(width => document.querySelector("aside").offsetWidth < width, initialWidth);
    await button(page, "Expand sidebar").click();
    await page.waitForFunction(width => document.querySelector("aside").offsetWidth === width, initialWidth);
  });

  await verifyInteraction(pages, "Task completion", async page => {
    const task = page.getByRole("checkbox", { name: /Mark "Finalize payment QA checklist"/ });
    await task.click();
    assert.equal(await task.getAttribute("aria-checked"), "true");
  });

  await verifyInteraction(pages, "Insight carousel", async page => {
    await button(page, "Next insight").click();
    await page.getByText("2 / 5", { exact: true }).waitFor();
    await button(page, "Previous insight").click();
    await page.getByText("1 / 5", { exact: true }).waitFor();
  });

  await verifyInteraction(pages, "Notifications", async page => {
    await button(page, "Notifications, 3 unread").click();
    const control = page.getByText("Mark all as read", { exact: true });
    await control.waitFor();
    await page.keyboard.press("Escape");
    await control.waitFor({ state: "hidden" });
  });

  await verifyInteraction(pages, "Account menu", async page => {
    await button(page, "Account menu").click();
    const menu = page.getByRole("menu");
    await menu.waitFor();
    await page.keyboard.press("Escape");
    await menu.waitFor({ state: "hidden" });
  });

  await verifyInteraction(pages, "New project", async page => {
    await button(page, "New project").click();
    await page.waitForURL(/#projects\/new$/);
    await heading(page, "All projects").waitFor();
    await page.waitForLoadState("networkidle");
  });
}

await mkdir(screenshotDir, { recursive: true });
const browser = await chromium.launch();
try {
  for (const width of widths) {
    const sessions = await Promise.all([upstream, local].map(url => openPage(browser, url, width)));
    const pages = sessions.map(session => session.page);
    const screenshots = await Promise.all(pages.map((page, index) => {
      const name = index === 0 ? "upstream" : "local";
      const path = fileURLToPath(new URL(`${name}-overview-${width}.png`, screenshotDir));
      return capture(page, path);
    }));
    assert(screenshots[0].equals(screenshots[1]), `Overview screenshot differs at ${width}px`);
    console.log(`Matched the full-page overview screenshot at ${width}px`);

    await verifyOverview(pages, width);
    if (width === 1440) await verifyRoutes(...pages);
    for (const { page, failures } of sessions) {
      assert.deepEqual(failures, [], `Browser errors for ${page.url()}`);
      await page.context().close();
    }
  }
} finally {
  await browser.close();
}
