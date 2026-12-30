/*
 * Makes the PDF of the hackathon brochure from its page, /event-brochure. Run
 * it again after any change to the page, and give the file a new name here and
 * in components/prospectus/content.ts (PDF): browsers keep /assets files for a
 * day.
 *
 *   pnpm dev                          (in another terminal)
 *   node scripts/prospectus-pdf.mjs
 *
 * Pass another address to print from there: node scripts/prospectus-pdf.mjs
 * http://localhost:3001/event-brochure. Needs Node 22 or later and Chrome; set
 * CHROME_PATH if Chrome isn't in the usual place.
 *
 * Every section has to fit one A4 sheet. If one is too tall, or a picture is
 * missing, this says which and leaves the old PDF alone.
 */
import { spawn } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const OUT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../public/assets/prospectus/studio1-hackathon-brochure-2027.pdf",
);
const url = process.argv[2] ?? "http://localhost:3000/event-brochure";

const CHROME = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].find((file) => file && existsSync(file));

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Tries again until it gets something, for as long as `seconds`. */
async function until(what, seconds, get) {
  for (let i = 0; i < seconds * 4; i++) {
    const found = await Promise.resolve()
      .then(get)
      .catch(() => null);
    if (found) return found;
    await wait(250);
  }
  throw new Error(`Gave up waiting for ${what}.`);
}

async function main() {
  if (!CHROME) throw new Error("Chrome not found. Set CHROME_PATH to it.");
  const profile = mkdtempSync(path.join(tmpdir(), "prospectus-"));
  const chrome = spawn(CHROME, [
    "--headless=new",
    "--remote-debugging-port=0",
    "--no-first-run",
    `--user-data-dir=${profile}`,
    "about:blank",
  ]);

  try {
    const port = await until("Chrome", 20, () =>
      readFileSync(path.join(profile, "DevToolsActivePort"), "utf8")
        .split("\n")[0]
        .trim(),
    );
    const tab = await until("a tab", 10, async () =>
      (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(
        (t) => t.type === "page",
      ),
    );
    const socket = new WebSocket(tab.webSocketDebuggerUrl);
    await new Promise((resolve) => (socket.onopen = resolve));

    let id = 0;
    const waiting = new Map();
    socket.onmessage = ({ data }) => {
      const message = JSON.parse(data);
      waiting.get(message.id)?.(message);
      waiting.delete(message.id);
    };
    const send = async (method, params = {}) => {
      const message = await new Promise((resolve) => {
        waiting.set(++id, resolve);
        socket.send(JSON.stringify({ id, method, params }));
      });
      if (message.error) throw new Error(`${method}: ${message.error.message}`);
      return message.result;
    };
    const run = async (expression) =>
      (
        await send("Runtime.evaluate", {
          expression,
          awaitPromise: true,
          returnByValue: true,
        })
      ).result.value;

    // The width of A4, and print styles from the start, so the cover picks its tall photo.
    await send("Emulation.setDeviceMetricsOverride", {
      width: 794,
      height: 1123,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await send("Emulation.setEmulatedMedia", { media: "print" });
    await send("Page.navigate", { url });
    await until(`the page at ${url}`, 120, () =>
      run(
        `document.readyState === "complete" && document.querySelectorAll(".pros-sheet").length`,
      ),
    );

    const page = await run(`(async () => {
      document.querySelector("nextjs-portal")?.remove();
      const pictures = [...document.images];
      pictures.forEach((picture) => (picture.loading = "eager"));
      const missing = [];
      await Promise.all(pictures.map((p) => p.decode().catch(() => missing.push(p.currentSrc || p.src))));
      await document.fonts.ready;
      const sheets = [...document.querySelectorAll(".pros-sheet")];
      return {
        sheets: sheets.length,
        missing,
        tooTall: sheets
          .filter((sheet) => sheet.scrollHeight > sheet.clientHeight + 1)
          .map((sheet) => sheet.getAttribute("aria-label") + " by " + (sheet.scrollHeight - sheet.clientHeight) + "px"),
      };
    })()`);
    if (page.missing.length)
      throw new Error(`Pictures that didn't load: ${page.missing.join(", ")}`);
    if (page.tooTall.length)
      throw new Error(`Too tall for a sheet: ${page.tooTall.join("; ")}`);

    const { data } = await send("Page.printToPDF", {
      printBackground: true,
      preferCSSPageSize: true,
      marginTop: 0,
      marginBottom: 0,
      marginLeft: 0,
      marginRight: 0,
    });
    const pdf = Buffer.from(data, "base64");
    const pages =
      pdf.toString("latin1").match(/\/Type\s*\/Page\b/g)?.length ?? 0;
    if (pages !== page.sheets)
      throw new Error(`Expected ${page.sheets} pages, got ${pages}.`);

    writeFileSync(OUT, pdf);
    console.log(
      `${OUT}\n${pages} pages, ${(pdf.length / 1024 / 1024).toFixed(1)} MB`,
    );
    socket.close();
  } finally {
    chrome.kill();
    await wait(500);
    rmSync(profile, {
      recursive: true,
      force: true,
      maxRetries: 10,
      retryDelay: 200,
    });
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
