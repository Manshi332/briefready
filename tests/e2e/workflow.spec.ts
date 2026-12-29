import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const start = async (page: Page, sample = "Bakery website") => {
  await page.goto("/");
  await page.getByRole("button", { name: sample }).click();
  await page.getByRole("button", { name: "Create brief" }).click();
};
const row = (page: Page, field: string) => page.locator(`[data-field="${field}"]`);
const noProblems = async (page: Page) => expect((await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);

test("paste, review, edit, ask and copy", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await start(page);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("4 confirmed, 3 unclear, 4 missing");

  // The invented suggestion is rejected and explained, never shown as Confirmed.
  await expect(page.locator(".rows")).not.toContainText(["Online ordering"]);
  await page.getByText("1 suggestion rejected by the checks").click();
  await expect(page.locator(".discarded")).toContainText("Online ordering. Its quote is not in the client's text.");

  // Selecting a point highlights its source phrase, and the other way round.
  await row(page, "image_owner").getByRole("button", { name: /Show in message/ }).click();
  await expect(page.locator("mark.is-active")).toHaveText("We'll send the photos by 10 January");
  await page.locator("mark", { hasText: "ASAP" }).click();
  await expect(row(page, "launch_date")).toHaveClass(/is-active/);

  // A fact added by the user is tagged and its question disappears.
  await expect(row(page, "budget")).toContainText("To be confirmed");
  await page.getByRole("button", { name: "Add Budget" }).click();
  await page.keyboard.type("₹30,000 maximum");
  await page.keyboard.press("Enter");
  await expect(row(page, "budget")).toHaveAttribute("data-status", "added");
  await expect(page.locator(".send ol")).not.toContainText("exact budget");

  await page.getByLabel("Another deliverable").fill("Price list");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.locator(".ticks")).not.toContainText("Price list");

  await page.getByRole("button", { name: "Copy questions" }).click();
  await expect(page.getByText("Questions copied")).toBeVisible();
  expect((await page.evaluate(() => navigator.clipboard.readText())).split("\n").length).toBeLessThanOrEqual(5);

  await page.getByRole("button", { name: "Copy brief" }).click();
  await expect(page.getByText("Brief copied")).toBeVisible();
  const brief = await page.evaluate(() => navigator.clipboard.readText());
  expect(brief).toContain("Launch date: To be confirmed");
  expect(brief).toContain("Budget: ₹30,000 maximum [Added by me");
  expect(brief).toContain("Deliverable: Price list [Added by me");
  expect(errors).toEqual([]);
});

test("still works when the AI fails", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Client's message").fill("FAIL Need a modern website with a menu page.");
  await page.getByRole("button", { name: "Create brief" }).click();
  await expect(page.getByText("The AI did not respond")).toBeVisible();
  await expect(row(page, "deliverable")).toHaveAttribute("data-status", "confirmed");
});

test("still works when the server cannot be reached", async ({ page }) => {
  await page.route("**/api/brief", (r) => r.abort());
  await start(page);
  await expect(page.getByText("The AI did not respond")).toBeVisible();
  await expect(row(page, "budget")).toHaveAttribute("data-status", "unclear");
});

test("with AI off, the text never leaves the browser", async ({ page }) => {
  const calls: string[] = [];
  page.on("request", (r) => r.method() === "POST" && calls.push(r.url()));
  await page.goto("/");
  await page.getByRole("button", { name: "Conflicting details" }).click();
  await page.getByLabel("Use AI to read the message").uncheck();
  await page.getByRole("button", { name: "Create brief" }).click();
  await expect(row(page, "budget")).toContainText("two different answers");
  expect(calls).toEqual([]);
});

test("pasted code is shown as text, never run", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Client's message").fill('<img src=x onerror="window.hit=1"> Need a website');
  await page.getByLabel("Use AI to read the message").uncheck();
  await page.getByRole("button", { name: "Create brief" }).click();
  await expect(page.locator(".message-text")).toContainText("<img src=x");
  expect(await page.evaluate(() => (window as unknown as { hit?: number }).hit)).toBeUndefined();
});

test("empty message gives a clear error", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Create brief" }).click();
  await expect(page.getByRole("alert").first()).toHaveText("Paste the client's message first.");
  await expect(page.getByLabel("Client's message")).toBeFocused();
});

test("no automatic accessibility failures and no sideways scrolling", async ({ page }) => {
  await page.goto("/");
  await noProblems(page);
  await page.getByRole("button", { name: "Bakery website" }).click();
  await page.getByRole("button", { name: "Create brief" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("confirmed");
  await noProblems(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test("works with the keyboard alone", async ({ page }, info) => {
  test.skip(info.project.name === "phone", "keyboard test runs on desktop");
  await page.goto("/");
  const press = async (key: string, times = 1) => { for (let n = 0; n < times; n++) await page.keyboard.press(key); };
  await press("Tab");
  await expect(page.getByLabel("Client's message")).toBeFocused();
  await page.keyboard.type("Need a website with a menu page.");
  await press("Tab", 5);
  await expect(page.getByRole("button", { name: "Create brief" })).toBeFocused();
  await press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
});
