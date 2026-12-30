/**
 * The free tools in a real browser. Reads only; open jobs are replaced by fixed ones.
 *   TOOLS_TEST_ORIGIN=http://localhost:3000 node tests/e2e/tools-ui.mjs
 * TOOLS_TEST_ONLY=typing,hub runs only the checks that start with those names.
 */
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { degrees, PDFDocument, StandardFonts } from "pdf-lib"
import { chromium } from "playwright"
import sharp from "sharp"

const origin = process.env.TOOLS_TEST_ORIGIN || "http://localhost:3000"
const shots = process.env.TOOLS_TEST_SCREENSHOTS
const PHONE = { width: 360, height: 780 }
const DESKTOP = { width: 1280, height: 900 }
const BIRTH = "1999-08-02"

const job = (slug, title, criteria, rest = {}) => ({ slug, title, department: "Test department", level: "CENTRAL", state: null, lastDate: "2099-01-10", ageText: "18 to 35 years", studyText: "Graduate", criteria: { age: { kind: "limits", min: 18, max: 99, on: "2026-01-01", strict: true }, study: { kind: "level", level: "graduate" }, conditions: [], ...criteria }, ...rest })
const OPEN_JOBS = [
  job("fits", "Clear clerk post", {}),
  job("age-fits", "Post that needs experience", { conditions: ["experience"] }),
  job("unclear", "Post with many limits", { age: { kind: "unclear" } }),
  job("empty", "Post without limits", { age: { kind: "missing" }, study: { kind: "missing" } }),
  job("too-old", "Post for the young", { age: { kind: "limits", min: 14, max: 18, on: "2026-01-01", strict: true } }),
]

async function open(browser, viewport, colorScheme = "light") {
  const context = await browser.newContext({ viewport, colorScheme, acceptDownloads: true })
  await context.addInitScript((theme) => { localStorage.setItem("cj-tour-seen", "1"); localStorage.setItem("theme", theme) }, colorScheme)
  const page = await context.newPage()
  const sent = []
  const problems = []
  page.on("request", (request) => sent.push({ url: request.url(), method: request.method(), body: request.postDataBuffer() }))
  page.on("pageerror", (error) => problems.push(String(error)))
  await page.route("**/api/tools/open-jobs", (route) => route.fulfill({ json: { success: true, data: OPEN_JOBS } }))
  page.setDefaultTimeout(12_000)
  return { context, page, sent, problems }
}

/** Opens a tool and waits until its controls respond. */
async function visit(page, path) {
  await page.goto(`${origin}${path}`, { timeout: 40_000 })
  await page.waitForFunction(() => Object.keys(document.querySelector("section[aria-label] select, section[aria-label] input") ?? {}).some((key) => key.startsWith("__reactProps")), null, { timeout: 40_000 })
}

async function shoot(page, name) {
  if (shots) await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true })
}

async function assertFitsWidth(page, name) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  assert.ok(overflow <= 0, `${name} is ${overflow}px too wide`)
}

/** Nothing typed or chosen in a tool may leave the browser. */
function assertPrivate(sent, words) {
  for (const { url, body } of sent) {
    const text = `${decodeURIComponent(url)} ${body?.toString("latin1") ?? ""}`
    for (const word of words) assert.ok(!text.includes(word), `${word} was sent to ${url}`)
    assert.ok((body?.length ?? 0) < 20_000 || !url.startsWith(origin), `A large request went to ${url}`)
  }
}

async function download(page, button) {
  // Building the file comes first and can be slow on a busy computer.
  await button.waitFor({ timeout: 45_000 })
  const [file] = await Promise.all([page.waitForEvent("download"), button.click()])
  return { name: file.suggestedFilename(), bytes: await readFile(await file.path()) }
}

async function eligibility(browser, viewport, name) {
  const { context, page, sent, problems } = await open(browser, viewport)
  await visit(page, "/tools/eligibility-checker")
  await page.getByText("Add your birth date and qualification").waitFor()
  await page.getByLabel("Date of birth").fill(BIRTH)
  await page.getByLabel("Highest qualification passed").selectOption("graduate")
  await page.getByText("We compared you with").waitFor()
  await page.getByRole("region", { name: "Fits you" }).getByText("Clear clerk post").waitFor()
  const show = (group) => page.getByRole("button", { name: group }).click()
  await shoot(page, `eligibility-jobs-${name}`)
  await show("1 Age fits")
  await page.getByRole("region", { name: "Age fits" }).getByText("Work experience is asked for.").waitFor()
  assert.equal(await page.getByText("Clear clerk post").count(), 0, "One group is shown at a time")
  await show("1 Does not fit")
  await page.getByRole("region", { name: "Does not fit" }).getByText("Post for the young").waitFor()
  await show("1 No limits listed")
  await page.getByText("Post without limits").waitFor()
  await show("1 Check the notice")
  await page.getByText("Post with many limits").waitFor()
  await assertFitsWidth(page, "Eligibility jobs")

  await page.getByRole("tab", { name: "Open jobs now" }).focus()
  await page.keyboard.press("ArrowRight")
  await page.getByRole("link", { name: /SSC CGL 2026 notice/ }).first().waitFor()
  await shoot(page, `eligibility-exams-${name}`)
  await assertFitsWidth(page, "Eligibility exams")

  assert.equal(await page.evaluate(() => localStorage.getItem("ChayanJobs_toolDetails")), null, "Nothing is saved without consent")
  await page.getByLabel("Remember on this device").check()
  await visit(page, "/tools/eligibility-checker")
  assert.equal(await page.getByLabel("Date of birth").inputValue(), BIRTH)
  await page.getByRole("button", { name: "Clear my details" }).click()
  assert.equal(await page.evaluate(() => localStorage.getItem("ChayanJobs_toolDetails")), null)
  assertPrivate(sent, [BIRTH, "02-08-1999"])
  assert.deepEqual(problems, [])
  await context.close()
}

async function openJobsFailure(browser) {
  const { context, page } = await open(browser, PHONE)
  await page.unroute("**/api/tools/open-jobs")
  let calls = 0
  await page.route("**/api/tools/open-jobs", (route) => (++calls < 3 ? route.fulfill({ status: 500, json: { success: false } }) : route.fulfill({ json: { success: true, data: OPEN_JOBS } })))
  await visit(page, "/tools/eligibility-checker")
  await page.getByLabel("Date of birth").fill(BIRTH)
  await page.getByLabel("Highest qualification passed").selectOption("graduate")
  const retry = page.getByRole("button", { name: "Try again" })
  await retry.waitFor()
  while (calls < 3) { await retry.click(); await page.waitForTimeout(300) }
  await page.getByText("Clear clerk post").waitFor()
  await context.close()
}

async function age(browser, viewport, name) {
  const { context, page, sent, problems } = await open(browser, viewport)
  await visit(page, "/tools/age-calculator")
  await page.getByLabel("Date of birth").fill(BIRTH)
  await page.getByLabel("Check against").selectOption("ssc-cgl-18-27")
  await page.getByRole("status").filter({ hasText: /26\s*years\s*11\s*months\s*30\s*days/ }).waitFor()
  await page.getByText("Your age is within the limit").waitFor()
  await page.getByText("Born from 2 Aug 1999 to 1 Aug 2008").waitFor()
  await shoot(page, `age-${name}`)
  await page.getByLabel("Date of birth").fill("1999-08-01")
  await page.getByText("You are over the upper age limit").waitFor()
  await page.getByText("OBC (non-creamy layer)", { exact: true }).click()
  await page.getByText("Your age is within the limit").waitFor()
  await page.getByLabel("Check against").selectOption("own")
  await page.getByLabel("Age as on").fill("2026-08-01")
  await page.getByLabel("Maximum").fill("27")
  await page.getByText("You have turned 27 but not 28").waitFor()
  await assertFitsWidth(page, "Age")
  await page.getByRole("link", { name: "See jobs that fit" }).click()
  await page.waitForURL("**/tools/eligibility-checker")
  assert.equal(await page.getByLabel("Date of birth").inputValue(), "1999-08-01", "The birth date carries over")
  assertPrivate(sent, ["1999-08-0"])
  assert.deepEqual(problems, [])
  await context.close()
}

async function salary(browser, viewport, name) {
  const { context, page, problems } = await open(browser, viewport)
  await visit(page, "/tools/salary-calculator")
  await page.getByText("₹67,910").first().waitFor()
  await page.getByLabel("City of posting").selectOption("Patna")
  await page.getByText("House rent allowance (20%)").waitFor()
  await page.getByLabel("I get a government house").check()
  await page.getByText("What if the 8th Pay Commission").click()
  await page.getByText("This is not a forecast").waitFor()
  await shoot(page, `salary-${name}`)
  await assertFitsWidth(page, "Salary")
  assert.deepEqual(problems, [])
  await context.close()
}

/** A noisy photo, so that its file is large. */
const noisyPhoto = (width, height) => sharp({ create: { width, height, channels: 3, background: "#88a", noise: { type: "gaussian", mean: 128, sigma: 40 } } }).jpeg({ quality: 95 }).toBuffer()

async function photo(browser, viewport, name) {
  const { context, page, sent, problems } = await open(browser, viewport)
  await visit(page, "/tools/photo-resizer")
  await page.setInputFiles("input[type=file]", { name: "secret-photo.jpg", mimeType: "image/jpeg", buffer: await noisyPhoto(1200, 1600) })
  const button = page.getByRole("button", { name: "Download JPG" })
  const documents = { photo: "Photo", signature: "Signature", thumb: "Left thumb impression", declaration: "Handwritten declaration" }
  const choose = async (id) => {
    const [exam, document] = id.split("-")
    await page.getByRole("group", { name: "Which form?" }).getByText(exam.toUpperCase(), { exact: true }).click()
    await page.getByRole("group", { name: "Which file?" }).getByText(documents[document], { exact: true }).click()
  }
  const expected = { "ibps-photo": [200, 230, 20, 50, 200], "ibps-signature": [140, 60, 10, 20, 200], "ssc-signature": [709, 236, 10, 20, 300], "ibps-thumb": [240, 240, 20, 50, 200], "ibps-declaration": [800, 400, 50, 100, 200], "upsc-photo": [600, 750, 20, 200, 300], "upsc-signature": [500, 500, 20, 100, 300] }
  for (const [id, [width, height, minKb, maxKb, dpi]] of Object.entries(expected)) {
    await choose(id)
    await page.getByRole("status").filter({ hasText: `KB, ${width} × ${height} pixels` }).waitFor()
    const { bytes } = await download(page, button)
    const meta = await sharp(bytes).metadata()
    assert.deepEqual([meta.format, meta.width, meta.height, meta.density], ["jpeg", width, height, dpi], id)
    assert.ok(bytes.length >= minKb * 1024 && bytes.length <= maxKb * 1000, `${id}: ${bytes.length} bytes`)
  }
  await choose("ibps-photo")
  await page.getByRole("status").filter({ hasText: "KB, 200 × 230" }).waitFor()
  const preview = page.getByRole("img", { name: /Preview/ })
  await preview.focus()
  const before = await preview.evaluate((canvas) => canvas.toDataURL())
  for (const key of ["+", "+", "ArrowLeft", "ArrowLeft"]) await page.keyboard.press(key)
  await page.waitForTimeout(200)
  assert.notEqual(await preview.evaluate((canvas) => canvas.toDataURL()), before, "The keyboard moves the picture")
  await shoot(page, `photo-${name}`)
  await assertFitsWidth(page, "Photo")

  await page.getByText("Other form", { exact: true }).click()
  await page.getByLabel("Maximum KB").fill("10")
  await page.getByText("Use 50 to 3000 pixels").waitFor()
  await page.setInputFiles("input[type=file]", { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello") })
  await page.getByText("We couldn't open this file").waitFor()
  assertPrivate(sent, ["secret-photo", "JFIF"])
  assert.deepEqual(problems, [])
  await context.close()
}

async function textPdf(words) {
  const pdf = await PDFDocument.create()
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  words.forEach((word, index) => {
    const page = pdf.addPage([595, 842])
    if (index === 1) page.setRotation(degrees(90))
    page.drawText(word, { x: 60, y: 760, size: 30, font })
  })
  return Buffer.from(await pdf.save())
}

async function scannedPdf() {
  const pdf = await PDFDocument.create()
  for (let index = 0; index < 2; index++) {
    const image = await pdf.embedJpg(await noisyPhoto(1240, 1754))
    pdf.addPage([595, 842]).drawImage(image, { x: 0, y: 0, width: 595, height: 842 })
  }
  return Buffer.from(await pdf.save())
}

/** The smallest PDF that says it is encrypted. */
const LOCKED_PDF = Buffer.from("%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\n4 0 obj<</Filter/Standard/V 1/R 2/O(12345678901234567890123456789012)/U(12345678901234567890123456789012)/P -4>>endobj\ntrailer<</Root 1 0 R/Encrypt 4 0 R/ID[<00><00>]>>\n%%EOF")

async function pageTexts(bytes) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs")
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(bytes), verbosity: 0 }).promise
  const pages = []
  for (let number = 1; number <= pdf.numPages; number++) {
    const page = await pdf.getPage(number)
    pages.push({ text: (await page.getTextContent()).items.map((item) => item.str).join(""), rotate: page.rotate })
  }
  return pages
}

async function documentKit(browser, viewport, name) {
  const { context, page, sent, problems } = await open(browser, viewport)
  const add = (...files) => page.setInputFiles("input[type=file]", files.map(([fileName, buffer, mimeType = "application/pdf"]) => ({ name: fileName, mimeType, buffer })))
  const tiles = page.getByRole("list", { name: "Pages in the new PDF" }).getByRole("listitem")
  await visit(page, "/tools/document-kit")

  await add(["words.pdf", await textPdf(["ALPHA", "BRAVO", "CHARLIE"])], ["marksheet.jpg", await noisyPhoto(900, 1200), "image/jpeg"], ["locked.pdf", LOCKED_PDF], ["broken.pdf", Buffer.from("not a pdf")])
  await page.getByText("locked.pdf has a password").waitFor()
  await page.getByText("broken.pdf could not be opened").waitFor()
  assert.equal(await tiles.count(), 4)
  await page.getByRole("button", { name: "Move page 3 earlier" }).click()
  await page.getByRole("button", { name: "Turn page 1 right" }).click()
  await shoot(page, `document-kit-${name}`)
  await page.getByRole("button", { name: "Make PDF (4 pages)" }).click()
  const joined = await download(page, page.getByRole("button", { name: "Download PDF" }))
  assert.deepEqual(await pageTexts(joined.bytes), [{ text: "ALPHA", rotate: 90 }, { text: "CHARLIE", rotate: 0 }, { text: "BRAVO", rotate: 90 }, { text: "", rotate: 0 }])

  for (let left = 4; left > 0; left--) await page.getByRole("button", { name: `Remove page ${left}` }).click()
  await add(["scan.pdf", await scannedPdf()])
  await tiles.nth(1).waitFor()
  await page.getByText("IBPS certificates", { exact: true }).click()
  await page.getByRole("button", { name: "Make PDF (2 pages)" }).click()
  await page.getByText("over your limit of 500 KB").waitFor()
  await page.getByRole("button", { name: "Redraw pages as pictures" }).click()
  const small = await download(page, page.getByRole("button", { name: "Download PDF" }))
  assert.ok(small.bytes.length <= 500_000, `${small.bytes.length} bytes`)
  assert.equal((await pageTexts(small.bytes)).length, 2)

  await page.getByText("Another limit", { exact: true }).click()
  await page.getByLabel("Maximum KB").fill("20")
  await page.getByRole("button", { name: "Make PDF (2 pages)" }).click()
  await page.getByRole("button", { name: "Redraw pages as pictures" }).click()
  await page.getByText("We can't reach 20 KB and keep it readable").waitFor({ timeout: 45_000 })
  await assertFitsWidth(page, "Document kit")
  assertPrivate(sent, ["words.pdf", "marksheet", "scan.pdf", "%PDF"])
  assert.deepEqual(problems, [])
  await context.close()
}

async function hub(browser, viewport, name) {
  const { context, page } = await open(browser, viewport, "dark")
  await page.goto(`${origin}/tools`)
  assert.equal(await page.locator(".cj-tools a[href^='/tools/']").count(), 9)
  await shoot(page, `hub-dark-${name}`)
  await assertFitsWidth(page, "Tools")
  await context.close()
}

const passageOf = async (page) => (await page.getByRole("region", { name: "Passage to type" }).innerText()).split(/\s+/).filter(Boolean)

async function typing(browser, viewport, name) {
  const { context, page, sent, problems } = await open(browser, viewport)
  await visit(page, "/tools/typing-test")
  const box = page.getByLabel("Type the passage here")
  const letters = (state) => page.locator(`[data-letter="${state}"]`).count()
  // The page swaps in its own text for this visit right after it loads.
  await page.waitForTimeout(1500)
  const words = await passageOf(page)
  await box.focus()
  await page.keyboard.type(`${words.slice(0, 6).join(" ")} `)
  assert.equal(await letters("wrong"), 0)
  assert.equal(await letters("right"), words.slice(0, 6).join("").length)
  await page.keyboard.type(`${words[6]}qz `)
  assert.equal(await letters("extra"), 2, "Extra letters are marked")
  await page.keyboard.type("~")
  assert.equal(await letters("wrong"), 1, "A wrong letter is marked at once")
  await page.keyboard.press("Backspace")
  assert.equal(await letters("wrong"), 0, "Backspace takes it back")
  await page.keyboard.press("ArrowLeft")
  await page.keyboard.type(`${words.slice(7, 12).join(" ")} `)
  const wrongBefore = await letters("wrong")
  await page.keyboard.type(`${words.slice(13, 18).join(" ")} `)
  assert.equal(await letters("wrong"), wrongBefore, "A skipped word does not turn the next ones wrong")
  await shoot(page, `typing-run-${name}`)
  const finish = page.getByRole("button", { name: "Finish" })
  assert.ok(await finish.isDisabled())
  await page.waitForFunction(() => ![...document.querySelectorAll("button")].find((button) => button.textContent === "Finish").disabled, null, { timeout: 20_000 })
  await finish.click()
  await page.getByRole("heading", { name: "2 wrong words" }).waitFor()
  await page.getByText(`${words[6]}qz`, { exact: true }).waitFor()
  await page.getByText("See this as a table").click()
  assert.ok((await page.getByRole("row").count()) > 3)
  await page.getByText(/Your last test: best/).click()
  await shoot(page, `typing-result-${name}`)
  await assertFitsWidth(page, "Typing result")

  await page.getByRole("button", { name: "Practise these words" }).click()
  assert.ok((await passageOf(page)).filter((word) => word === words[6]).length > 2, "The missed word comes back")
  await page.reload()
  await page.getByText(/Your last test: best/).waitFor()
  await page.getByRole("button", { name: "Practise these keys" }).click()
  await page.waitForFunction(() => [...document.querySelectorAll("section[aria-label='Choose a test'] select")].some((select) => select.value === "weak"))

  await page.getByLabel("Text", { exact: true }).selectOption("own")
  await page.getByText("Add your text").waitFor()
  await page.getByLabel("Your text").fill("My  own secretpassage")
  await box.focus()
  await page.keyboard.type("My own")
  await page.keyboard.press("Escape")
  assert.equal(await box.inputValue(), "", "Escape starts again")
  await page.getByText("Options", { exact: true }).click()
  await page.getByRole("switch", { name: /Allow Backspace/ }).click()
  await box.focus()
  await page.keyboard.type("My owm")
  await page.keyboard.press("Backspace")
  assert.equal(await box.inputValue(), "My owm", "Backspace can be turned off")
  await page.keyboard.type(" secretpassage")
  await page.getByRole("heading", { name: "1 wrong word" }).waitFor()

  await page.getByText("SSC exam", { exact: true }).click()
  await page.getByLabel("Exam", { exact: true }).selectOption("cgl-dest")
  await page.getByRole("timer").filter({ hasText: "15:00" }).waitFor()
  await page.getByRole("button", { name: "Clear key record" }).click()
  await page.getByText("Keys you miss").waitFor({ state: "detached" })
  await assertFitsWidth(page, "Typing")
  assertPrivate(sent, ["secretpassage"])
  assert.deepEqual(problems, [])
  await context.close()
}

async function dowry(browser, viewport, name) {
  const { context, page, sent, problems } = await open(browser, viewport)
  await visit(page, "/tools/dowry-calculator")
  const selects = page.getByRole("region", { name: "About the match" }).locator("select")
  const predict = page.getByRole("button", { name: "Predict dowry" })
  await selects.first().selectOption("Government job")
  await predict.click()
  await page.getByText("10 answers are missing.").waitFor()
  for (let i = 1; i < (await selects.count()); i++) await selects.nth(i).selectOption({ index: 1 })
  await predict.click()
  const film = page.getByRole("region", { name: "Short film" })
  await film.getByText("The wedding day.").waitFor()
  await page.waitForTimeout(1500)
  const video = await film.locator("video").evaluate((v) => ({ time: v.currentTime, muted: v.muted, width: v.videoWidth }))
  assert.ok(video.time > 0.5 && video.width > 0 && !video.muted, `the real film plays with sound: ${JSON.stringify(video)}`)
  if (shots) await film.screenshot({ path: `${shots}/film-1-${name}.png` })
  await film.getByRole("button", { name: "Pause" }).click()
  await film.getByRole("button", { name: "Play" }).waitFor()
  await page.waitForTimeout(300)
  const bar = film.locator("[style*=width]")
  const paused = await bar.getAttribute("style")
  await page.waitForTimeout(600)
  assert.equal(await bar.getAttribute("style"), paused, "Pause stops the film")
  await film.getByRole("button", { name: "Play" }).click()
  for (const [i, line] of ["Our boy has a government job.", "Hello, 112?", "Your car has come", "Papa, you said"].entries()) {
    await film.getByText(line).waitFor()
    await page.waitForTimeout(2200)
    if (shots) await film.screenshot({ path: `${shots}/film-${i + 2}-${name}.png` })
  }
  const total = page.getByRole("status").filter({ hasText: "Predicted dowry" })
  await total.waitFor()
  await page.getByText("Film and music credits").click()
  await page.getByRole("link", { name: "Pawari Wedding Song 1" }).waitFor()
  await page.getByRole("button", { name: "Watch again" }).click()
  await film.getByRole("button", { name: "Skip" }).click()
  for (let i = 0; i < (await selects.count()); i++) {
    for (const option of await selects.nth(i).locator("option:not([value=''])").allTextContents()) {
      await selects.nth(i).selectOption(option)
      assert.match(await total.innerText(), /₹0\n/)
    }
  }
  assert.equal(await page.getByText("+ ₹0", { exact: true }).count(), await selects.count())
  assert.doesNotMatch(await page.getByRole("region", { name: "Result" }).innerText(), /₹[1-9]/, "No amount is ever suggested")

  assert.equal(await page.getByRole("navigation", { name: "Free tools" }).count(), 0, "No links to other tools on a tool page")
  await page.getByLabel("His monthly pay, in rupees").fill("40000")
  await page.getByLabel("Raise each year").fill("0")
  await page.getByText("₹1,53,60,000", { exact: true }).waitFor()

  const answer = (question, choice) => page.getByRole("group", { name: question }).getByText(choice, { exact: true }).click()
  await answer(/Did his side ask/, "Yes")
  await page.getByText("This is a dowry demand").waitFor()
  await answer(/Did his side ask/, "No")
  await answer(/settled as part/, "No")
  await answer(/written list/, "Yes")
  await answer(/customary/, "Yes")
  await page.getByText("The law allows this present").waitFor()

  await page.getByLabel("Amount asked for, in rupees").fill("734512")
  await page.getByText("₹7,34,512", { exact: true }).waitFor()
  assert.equal(await page.locator("a[href='tel:181']").count(), 1)
  await shoot(page, `dowry-${name}`)
  await assertFitsWidth(page, "Dowry")
  assertPrivate(sent, ["40000", "734512", "7,34,512"])
  assert.deepEqual(problems, [])
  await context.close()
}

async function marks(browser, viewport, name) {
  const { context, page, problems } = await open(browser, viewport)
  await visit(page, "/tools/marks-calculator")
  const fill = async (part, right, wrong) => {
    await page.getByLabel(`${part}, right`).fill(String(right))
    await page.getByLabel(`${part}, wrong`).fill(String(wrong))
  }
  await fill("Reasoning", 20, 5)
  await fill("General Awareness", 15, 4)
  await fill("Quantitative Aptitude", 18, 2)
  await fill("English", 22, 1)
  await page.getByRole("status").filter({ hasText: /144\s*out of 200/ }).waitFor()
  await shoot(page, `marks-${name}`)
  await fill("English", 22, 4)
  await page.getByText("Only 25 questions").waitFor()
  await page.getByLabel("Paper", { exact: true }).selectOption("own")
  await page.getByLabel("Whole paper, right").fill("50")
  await page.getByLabel("Whole paper, wrong").fill("20")
  await page.getByRole("status").filter({ hasText: /45\s*out of 100/ }).waitFor()
  await assertFitsWidth(page, "Marks")
  assert.deepEqual(problems, [])
  await context.close()
}

async function percentage(browser, viewport, name) {
  const { context, page, problems } = await open(browser, viewport)
  await visit(page, "/tools/percentage-calculator")
  await page.getByLabel("Row 1, marks you got").fill("2999.5")
  await page.getByLabel("Row 1, maximum marks").fill("5000")
  await page.getByRole("status").filter({ hasText: "59.99%" }).waitFor()
  assert.match(await page.getByRole("listitem").filter({ hasText: "60% or more" }).innerText(), /No/)
  assert.match(await page.getByRole("listitem").filter({ hasText: "55% or more" }).innerText(), /Yes/)
  await shoot(page, `percentage-${name}`)
  await page.getByText("CGPA", { exact: true }).first().click()
  await page.getByLabel("CGPA", { exact: true }).last().fill("8.2")
  await page.getByText("CGPA × 9.5", { exact: true }).click()
  await page.getByRole("status").filter({ hasText: "77.90%" }).waitFor()
  await assertFitsWidth(page, "Percentage")
  assert.deepEqual(problems, [])
  await context.close()
}

/** Wide header menu on a computer, side menu on a phone. */
async function headerMenu(browser, viewport) {
  const { context, page, problems } = await open(browser, viewport)
  await visit(page, "/tools/age-calculator")
  if (viewport === PHONE) {
    await page.getByRole("button", { name: "Open menu" }).click()
    const links = page.getByRole("dialog").locator("a[href^='/tools/']")
    await links.first().waitFor()
    assert.equal(await links.count(), 9)
    await page.waitForTimeout(500)
    await page.getByRole("dialog").getByText("All free tools").scrollIntoViewIfNeeded()
    if (shots) await page.screenshot({ path: `${shots}/menu-phone.png` })
    return context.close()
  }
  const nav = page.getByRole("navigation", { name: "Main" })
  for (const [label, columns, each] of [["Jobs", 3, 4], ["Tools", 4, 2], ["More", 3, 2]]) {
    await nav.getByRole("button", { name: label }).click()
    const panel = nav.locator(".nav-panel")
    await panel.waitFor()
    assert.equal(await panel.count(), 1, "One panel at a time")
    const counts = await panel.locator("section").evaluateAll((sections) => sections.map((section) => section.querySelectorAll("a").length))
    assert.deepEqual(counts, Array(columns).fill(each), label)
    const tops = await panel.locator("section h2").evaluateAll((titles) => titles.map((title) => Math.round(title.getBoundingClientRect().top)))
    assert.equal(new Set(tops).size, 1, `${label} columns are side by side`)
    const box = await panel.boundingBox()
    assert.ok(box.x >= 0 && box.x + box.width <= viewport.width, `${label} fits the window`)
    await page.waitForTimeout(250)
    if (shots) await page.screenshot({ path: `${shots}/menu-${label.toLowerCase()}.png`, clip: { x: 0, y: 0, width: viewport.width, height: 480 } })
  }
  await page.keyboard.press("Escape")
  await nav.locator(".nav-panel").waitFor({ state: "detached" })
  const tools = nav.getByRole("button", { name: "Tools" })
  await page.mouse.move(10, 600)
  await tools.hover()
  await nav.getByRole("link", { name: "Typing test" }).hover()
  await page.waitForTimeout(500)
  assert.ok(await nav.locator(".nav-panel").isVisible(), "Stays open while the mouse is in the panel")
  await page.mouse.move(10, 700)
  await nav.locator(".nav-panel").waitFor({ state: "detached" })
  await tools.focus()
  await page.keyboard.press("Enter")
  await page.keyboard.press("Tab")
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute("href")), "/tools/eligibility-checker")
  await page.keyboard.press("Escape")
  assert.equal(await page.evaluate(() => document.activeElement.textContent), "Tools", "Escape returns to the button")
  assert.deepEqual(problems, [])
  await context.close()
}

const checks = { headerMenu, typing, dowry, marks, percentage, hub, eligibility, age, salary, photo, documentKit }
const browser = await chromium.launch()
const runs = [["openJobsFailure", () => openJobsFailure(browser)]]
for (const [name, check] of Object.entries(checks)) for (const [size, viewport] of Object.entries({ phone: PHONE, desktop: DESKTOP })) runs.push([`${name} on ${size}`, () => check(browser, viewport, size)])
let failures = 0
const only = process.env.TOOLS_TEST_ONLY?.split(",")
const queue = runs.filter(([name]) => !only || only.some((word) => name.startsWith(word)))
await Promise.all(
  Array.from({ length: 3 }, async () => {
    for (let run = queue.shift(); run; run = queue.shift()) {
      try {
        await run[1]()
        console.log(`ok    ${run[0]}`)
      } catch (error) {
        failures++
        console.log(`FAIL  ${run[0]}\n      ${String(error.message).slice(0, 600)}`)
      }
    }
  })
)
await browser.close()
process.exit(failures ? 1 : 0)
