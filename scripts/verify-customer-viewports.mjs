// Start the app first: npm run dev:customer
// Install browser tooling: npm install --no-save playwright && npx playwright install chromium
// Run: node scripts/verify-customer-viewports.mjs
// This script checks rendered layout; exact Figma pixel parity requires reference screenshots.
import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
const base=process.env.NUWERAA_URL||'http://localhost:5173';
const output = 'artifacts/customer-viewport-check';
await mkdir(output,{recursive:true});
const browser=await chromium.launch({headless:true});
const views=[{name:'desktop',width:1440,height:900},{name:'tablet',width:768,height:1024},{name:'mobile',width:375,height:812}];
const routes=[
 {name:'super-admin-dashboard',route:'super-admin/0',chart:true},
 {name:'admin-dashboard',route:'admin/0',chart:true},
 {name:'team-leader-dashboard',route:'team-leader/0',chart:true},
 {name:'member-dashboard',route:'member/0',memberList:true},
 {name:'team-leader-performance',route:'team-leader/10',chart:true},
 {name:'member-kpi-history',route:'member/kpi-history',chart:true},
 {name:'admin-organization-scope',route:'admin/1'},
];
const results=[];let failed=false;
try{
 for(const v of views){
  const page=await browser.newPage({viewport:{width:v.width,height:v.height},deviceScaleFactor:1});
  const errors=[];
  page.on('pageerror',error=>errors.push(String(error)));
  for(const item of routes){
   errors.length=0;
   await page.goto(base+'/#/preview/'+item.route,{waitUntil:'networkidle'});
   const heading=await page.locator('.page-heading h1').count();
   const chart=await page.locator('.kc-root svg').count();
   const memberRows=await page.locator('.member-kpi-row').count();
   const followUpCard=item.route==='team-leader/0'?await page.locator('.team-workspace-followups').count():null;
   const followUpRows=item.route==='team-leader/0'?await page.locator('.team-workspace-followups tbody tr').count():null;
   const geometry=await page.evaluate(()=>{
     const ui=[...document.querySelectorAll('.main-content .kc-root,.main-content .member-kpi-row')];
     return {scrollWidth:document.documentElement.scrollWidth,viewport:innerWidth,
      chartOverflows:ui.filter(el=>{const r=el.getBoundingClientRect();return r.left< -1||r.right>innerWidth+1}).length,
      chartSizes:[...document.querySelectorAll('.kc-root svg')].map(el=>{const r=el.getBoundingClientRect();return {width:Math.round(r.width),height:Math.round(r.height)}}),
      tableScrollable:[...document.querySelectorAll('.rs-scroll')].every(el=>el.scrollWidth>=el.clientWidth&&el.getBoundingClientRect().right<=innerWidth+1)};
   });
   const ok=heading===1&&errors.length===0&&geometry.scrollWidth<=geometry.viewport+1&&geometry.chartOverflows===0&&geometry.tableScrollable&&(!item.chart||chart>0)&&(!item.memberList||memberRows===4)&&(item.route!=='team-leader/0'||(followUpCard===1&&followUpRows===2));
   const row={viewport:v.name,route:item.name,ok,heading,chart,memberRows,followUpCard,followUpRows,...geometry,errors};
   results.push(row);if(!ok)failed=true;console.log(JSON.stringify(row));
   await page.screenshot({path:output+'/'+v.name+'-'+item.name+'.png',fullPage:true});
   if(item.route==='super-admin/0'||item.route==='admin/0'){
    for(const mode of ['Bars','Trend','Donut']){
     await page.getByRole('group',{name:'Chart display mode'}).getByRole('button',{name:mode}).click();
     const count=await page.locator('.kc-root svg,.kc-bars').count();
     if(count===0){failed=true;results.push({viewport:v.name,route:item.name,mode,ok:false});}
     await page.screenshot({path:output+'/'+v.name+'-'+item.name+'-'+mode.toLowerCase()+'.png',fullPage:true});
    }
   }
  }
  await page.close();
 }
}finally{await browser.close()}
await writeFile(output+'/results.json',JSON.stringify(results,null,2));
console.log('Screenshots and results: '+output);
if(failed)process.exitCode=1;
