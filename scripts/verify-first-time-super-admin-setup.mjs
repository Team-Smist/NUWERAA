import {chromium} from 'playwright';
const browser=await chromium.launch({headless:true});const page=await browser.newPage();const base=process.env.NUWERAA_URL||'http://localhost:5173';
try{
 await page.goto(base+'/#/preview/super-admin/first-time-setup',{waitUntil:'networkidle'});
 if(await page.getByRole('heading',{name:'Organization identity'}).count()!==1)throw Error('Stage 1 missing');
 if(await page.locator('.fts-index button').count()!==16)throw Error('Expected 16 Figma stages');
 await page.getByRole('button',{name:'3',exact:true}).click();
 if(await page.getByRole('heading',{name:'Create organization units'}).count()!==1)throw Error('Unit step missing');
 await page.getByRole('button',{name:'4',exact:true}).click();
 if(await page.getByRole('heading',{name:'Create teams'}).count()!==1)throw Error('Team step missing');
 await page.getByRole('button',{name:'9',exact:true}).click();
 if(await page.getByRole('heading',{name:'Register organization source'}).count()!==1)throw Error('Data source step missing');
 await page.getByRole('button',{name:'16',exact:true}).click();
 if(await page.getByText('Cannot activate or launch',{exact:false}).count()===0)throw Error('Launch safety gate missing');
 console.log('PASS original 16-stage onboarding route and safety gates');
}finally{await browser.close()}
