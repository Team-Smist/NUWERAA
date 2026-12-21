import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
const base=process.env.NUWERAA_URL||'http://localhost:5173';
const out='artifacts/customer-interaction-check';
await mkdir(out,{recursive:true});
const rolePages={
 'super-admin':18,'admin':17,'team-leader':11,'member':11
};
const viewports=[{label:'desktop',width:1440,height:900},{label:'tablet',width:768,height:1024},{label:'mobile',width:375,height:812}];
const results=[];const browser=await chromium.launch({headless:true});
const verify=(name,ok,detail={})=>{results.push({name,ok,...detail});console.log((ok?'PASS ':'FAIL ')+name);};
try{
 for(const size of viewports){
  const page=await browser.newPage({viewport:{width:size.width,height:size.height}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  for(const [role,count] of Object.entries(rolePages)){
   for(let index=0;index<count;index++){
    errors.length=0;
    await page.goto(base+'/#/preview/'+role+'/'+index,{waitUntil:'networkidle'});
    const title=await page.locator('.page-heading h1').count();
    if(role==='team-leader'&&index===0){verify(size.label+' TL pending follow-ups card',await page.locator('.team-workspace-followups').count()===1);verify(size.label+' TL follow-up rows',await page.locator('.team-workspace-followups tbody tr').count()===2);}
    if(role==='admin'&&index===0){verify(size.label+' Admin source retest priority',await page.getByText('1 source requires connection retest').count()===1);}
    const nav=await page.locator('.nav-list a').count();
    const denied=await page.getByText('Access Denied',{exact:true}).count();
    const width=await page.evaluate(()=>document.documentElement.scrollWidth);
    verify(size.label+' '+role+'/'+index,title===1&&nav===count&&denied===0&&errors.length===0&&width<=size.width+1,{title,nav,errors:[...errors],width});
   }
   // A route from a different role must never reveal a dedicated page.
   await page.goto(base+'/#/preview/'+role+'/unrecognized-private-page',{waitUntil:'networkidle'});
   verify(size.label+' '+role+' invalid route',await page.getByText('Access Denied',{exact:true}).count()>0);
   await page.goto(base+'/#/preview/'+role+'/0',{waitUntil:'networkidle'});
   const ai=page.getByRole('button',{name:'AI Insights'});
   verify(size.label+' '+role+' AI entry',await ai.count()===1);
   if(await ai.count()){
    await ai.click();
    verify(size.label+' '+role+' AI preview navigation',(await page.locator('.page-heading h1').textContent())==='AI Explanation');
    const preview=page.getByRole('button',{name:'Preview explanation'});if(await preview.count()){await preview.click();verify(size.label+' '+role+' AI advisory',await page.getByText('No AI model was called',{exact:false}).count()>0);}
   }
   if(size.width<=720){
    await page.goto(base+'/#/preview/'+role+'/0',{waitUntil:'networkidle'});
    await page.getByRole('button',{name:'Toggle navigation'}).click();
    verify(size.label+' '+role+' mobile menu',await page.locator('.sidebar-open').count()===1);
    await page.getByRole('button',{name:'Close navigation'}).click();
    verify(size.label+' '+role+' mobile dismiss',await page.locator('.sidebar-open').count()===0);
   }
  }
  await page.close();
 }
 const page=await browser.newPage();
 // Member access must not expose Admin or Super Admin workflows.
 for(const slug of ['team-create','user-invite','kpi-definition','resolve','transfer-review']){
  await page.goto(base+'/#/preview/member/'+slug,{waitUntil:'networkidle'});
  verify('member denied '+slug,await page.getByText('Access Denied',{exact:true}).count()>0);
 }
 // Preview forms use local validation and must not submit network writes.
 let writes=0;
 page.on('request',req=>{if(['POST','PUT','PATCH','DELETE'].includes(req.method()))writes++;});
 for(const [route,buttonName] of [
  ['admin/team-create','Review Team'],
  ['admin/user-invite','Review Invitation'],
  ['team-leader/activity-create','Review and save'],
  ['member/alert-ack','Review acknowledgement']
 ]){
  await page.goto(base+'/#/preview/'+route,{waitUntil:'networkidle'});
  const button=page.getByRole('button',{name:new RegExp(buttonName)});
  verify('form available '+route,await button.count()>0);
  if(await button.count()){
   await button.click();
   const invalid=await page.locator('input:invalid,select:invalid,textarea:invalid').count();
   verify('required input validation '+route,invalid>0);
  }
 }
 verify('preview performs no backend writes',writes===0,{writes});
 await page.close();
}finally{await browser.close();await writeFile(out+'/results.json',JSON.stringify(results,null,2));}
const bad=results.filter(x=>!x.ok);console.log(JSON.stringify({checks:results.length,failures:bad.length,output:out}));if(bad.length)process.exitCode=1;
