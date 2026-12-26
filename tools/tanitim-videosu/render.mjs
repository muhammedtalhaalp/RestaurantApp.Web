// LezzetPOS tanıtım videosu: sahne.html'i kare kare çizip ffmpeg ile mp4 yapar.
// Kullanım: node render.mjs <ffmpeg.exe> [cikti.mp4] [--fps 30] [--dikey] [--kareler 1,8.5,14]
//   --dikey: Instagram için 1080x1920 sürüm.
//   --kareler verilirse video yerine o saniyelerin PNG görüntüleri yazılır (kontrol için).
import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(name); return i >= 0 ? args.splice(i, 2)[1] : def; };
const fps = Number(opt("--fps", 30));
const stills = opt("--kareler", null);
const vertical = args.includes("--dikey"); if (vertical) args.splice(args.indexOf("--dikey"), 1);
const size = vertical ? { width: 1080, height: 1920 } : { width: 1920, height: 1080 };
const [ffmpeg, out = resolve(here, "cikti", vertical ? "lezzetpos-tanitim-dikey.mp4" : "lezzetpos-tanitim.mp4")] = args;
const chrome = process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe";

const browser = await chromium.launch({ executablePath: chrome });
const page = await browser.newPage({ viewport: size });
await page.goto(pathToFileURL(resolve(here, "sahne.html")).href + (vertical ? "?render&dikey" : "?render"));
await page.evaluate(() => Promise.all([document.fonts.ready, window.READY]));
const duration = await page.evaluate(() => window.DURATION);
mkdirSync(dirname(out), { recursive: true });

if (stills) {
  for (const s of stills.split(",").map(Number)) {
    await page.evaluate(t => window.renderAt(t), s);
    const file = resolve(dirname(out), `kare-${String(s).padStart(5, "0")}.png`);
    await page.screenshot({ path: file });
    console.log(file);
  }
} else {
  if (!ffmpeg) { console.error("ffmpeg yolu gerekli: node render.mjs <ffmpeg.exe>"); process.exit(1); }
  const ff = spawn(ffmpeg, ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(fps), "-i", "-",
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18", "-preset", "medium", "-movflags", "+faststart", out], { stdio: ["pipe", "inherit", "inherit"] });
  const total = Math.round(duration * fps);
  for (let i = 0; i < total; i++) {
    await page.evaluate(t => window.renderAt(t), i / fps);
    const png = await page.screenshot({ type: "png" });
    if (!ff.stdin.write(png)) await new Promise(r => ff.stdin.once("drain", r));
    if (i % fps === 0) process.stdout.write(`\r${Math.round(i / fps)}/${duration} sn`);
  }
  ff.stdin.end();
  await new Promise(r => ff.on("close", r));
  console.log("\n" + out);
}
await browser.close();
