// Run after starting the customer app: npm run dev:customer
// Install browser tooling locally: npm install --no-save playwright && npx playwright install chromium
// Execute: node scripts/verify-customer-viewports.mjs
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

const output = 'artifacts/customer-viewport-check';
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true });
const widths = [{ name:'desktop',width:1440,height:900 },{ name:'tablet',width:768,height:1024 },{ name:'mobile',width:375,height:812 }];
const roles = ['super-admin','admin','team-leader','member'];
let failed = false;
try {
 for(const view of widths){
  const page = await browser.newPage({viewport:{width:view.width,height:view.height},deviceScaleFactor:1});
  for(const role of roles){
   const url = 'http://localhost:5173/#/preview/'+role+'/0';
   await page.goto(url, {waitUntil:'networkidle'});
   await page.screenshot({path:output+'/'+view.name+'-'+role+'.png',fullPage:true});
   const result = await page.evaluate(() => ({
     documentWidth:document.documentElement.scrollWidth,
     viewportWidth:window.innerWidth,
     topbarHeight:Math.round(document.querySelector('.topbar')?.getBoundingClientRect().height||0),
     linksVisible:[...document.querySelectorAll('.preview-nav a')].every(a=>{const r=a.getBoundingClientRect();return r.width>0&&r.height>0}),
     sidebarOffscreen: window.innerWidth<=720 ? (document.querySelector('.sidebar')?.getBoundingClientRect().right||0)<=1 : undefined
   }));
   const ok = result.documentWidth<=result.viewportWidth+1 && result.linksVisible && result.sidebarOffscreen!==false;
   console.log(JSON.stringify({viewport:view.name,role,ok,...result}));
   if(!ok)failed=true;
  }
  await page.close();
 }
}finally{await browser.close();}
if(failed)process.exitCode=1;
