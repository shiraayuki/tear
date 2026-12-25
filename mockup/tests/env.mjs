import {chromium} from 'playwright';
import fs from 'fs';
import {fileURLToPath} from 'url';
/* Pfade relativ zum Repo. Browser: CHROMIUM (Pfad), sonst Edge unter Windows, sonst Chromium von Playwright */
export const MOCKUP=new URL('../tear-mockup.html',import.meta.url).href;
export const ROOT=fileURLToPath(new URL('../',import.meta.url));
export const OUT=fileURLToPath(new URL('./out/',import.meta.url));
fs.mkdirSync(OUT,{recursive:true});
export const open_browser=(o={})=>chromium.launch({...(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:process.platform==='win32'?{channel:'msedge'}:{}),...o});
