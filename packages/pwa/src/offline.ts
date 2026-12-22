import { applications, type Application } from "@kindle-clover/shared";
import { pwaTheme } from "./manifest.ts";

export function offlineDocument(application: Application): string {
  const { name } = applications[application];
  const { color, background } = pwaTheme[application];
  return `<!doctype html>
<html lang="th">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>Kindle Clover ${name} — ออฟไลน์</title>
  <meta name="theme-color" content="${color}">
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; min-height: 100dvh; display: grid; place-items: center; padding: 24px; background: ${background}; color: #26342b; font-family: system-ui, sans-serif; }
    main { width: min(100%, 420px); padding: 32px; border-radius: 20px; background: white; box-shadow: 0 8px 32px #0000000c; }
    .brand { font-weight: 600; color: ${color}; }
    h1 { font-size: 1.7rem; margin: 12px 0; }
    p { line-height: 1.65; }
    a { display: grid; place-items: center; min-height: 48px; padding: 12px 16px; border-radius: 8px; background: ${color}; color: white; text-decoration: none; font-weight: 600; margin-top: 24px; }
    a:focus-visible { outline: 3px solid ${color}; outline-offset: 3px; }
  </style>
</head>
<body>
  <main>
    <p class="brand">Kindle Clover ${name}</p>
    <h1>ไม่สามารถเชื่อมต่อได้</h1>
    <p>ขณะนี้ระบบออฟไลน์ กรุณาเชื่อมต่ออินเทอร์เน็ตเพื่อตรวจสอบข้อมูลและทำรายการ</p>
    <a href="/">ลองอีกครั้ง</a>
  </main>
</body>
</html>`;
}
