// Рисует иконки приложения из SVG через Chrome (puppeteer-core). Запуск: npm run icons
import fs from "node:fs";
import puppeteer from "puppeteer-core";

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const svg = (pad) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <radialGradient id="bg" cx="50%" cy="40%" r="75%"><stop offset="0" stop-color="#2A0F3A"/><stop offset="1" stop-color="#06060A"/></radialGradient>
    <radialGradient id="b" cx="38%" cy="30%" r="80%"><stop offset="0" stop-color="#fff" stop-opacity=".6"/><stop offset=".2" stop-color="#FF5C8A"/><stop offset="1" stop-color="#7A2BFF"/></radialGradient>
    <filter id="glow"><feGaussianBlur stdDeviation="14" result="g"/><feMerge><feMergeNode in="g"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  </defs>
  <rect width="512" height="512" fill="url(#bg)"/>
  <g transform="translate(256 270) scale(${pad}) translate(-256 -270)">
    <g filter="url(#glow)">
      <path d="M170,150 L190,70 L225,130 Z M342,150 L322,70 L287,130 Z" fill="#FFD23C"/>
      <circle cx="256" cy="270" r="140" fill="url(#b)"/>
    </g>
    <ellipse cx="206" cy="262" rx="30" ry="32" fill="#fff"/><circle cx="212" cy="268" r="16" fill="#06060A"/>
    <ellipse cx="306" cy="262" rx="30" ry="32" fill="#fff"/><circle cx="312" cy="268" r="16" fill="#06060A"/>
    <path d="M196,330 Q256,370 316,330 Z" fill="#06060A"/>
    <path d="M226,334 L234,352 L242,337 Z M270,337 L278,352 L286,334 Z" fill="#fff"/>
    <rect x="120" y="150" width="20" height="270" rx="6" fill="#3CF0FF" transform="rotate(-38 256 270)" filter="url(#glow)"/>
  </g>
</svg>`;

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true });
const page = await browser.newPage();
for (const [name, size, pad] of [["icon-180", 180, 1], ["icon-192", 192, 1], ["icon-512", 512, 1], ["icon-maskable-512", 512, 0.78]]) {
  await page.setViewport({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0">${svg(pad).replace("<svg ", `<svg width="${size}" height="${size}" `)}</body></html>`);
  await page.screenshot({ path: `public/icons/${name}.png`, omitBackground: false });
}
await browser.close();
console.log("иконки:", fs.readdirSync("public/icons").join(", "));
