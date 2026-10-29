import {chromium} from 'playwright';
const browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width:1280,height:900}});const base=process.env.NUWERAA_URL||'http://localhost:5173';const checks=[];
const assert=async(label,expected)=>{const got=await page.getByRole('heading',{name:expected}).count();checks.push({label,ok:got===1});if(got!==1)throw Error(label+' missing: '+expected)};
try{
 await page.goto(base+'/#/welcome',{waitUntil:'networkidle'});
 await page.getByRole('button',{name:'First Super Admin deployment setup'}).click();
 await assert('bootstrap stage','Initial Super Admin activation');
 await page.locator('.sa-bootstrap form input[type=password]').fill('sample-demo');
 await page.getByRole('button',{name:/Verify & Continue/}).click();
 await assert('password stage','Secure account setup');
 await page.locator('.sa-bootstrap form input[type=password]').first().fill('sample-pass-123');
 await page.locator('.sa-bootstrap form input[type=password]').last().fill('sample-pass-123');
 await page.getByRole('button',{name:/Save Password/}).click();
 await assert('TOTP stage','Mandatory two-factor authentication');
 await page.getByLabel('Enter current authenticator code').fill('123456');
 await page.getByRole('button',{name:/Verify MFA/}).click();
 await assert('recovery stage','Account recovery setup');
 const secretLeak=await page.getByText('Actual QR and secret must come from the secure backend.').count();
 checks.push({label:'TOTP QR placeholder instead of real secret',ok:secretLeak===1});
 await page.locator('.sa-bootstrap-check input').check();
 await page.getByRole('button',{name:/Continue to Onboarding/}).click();
 await assert('completion notice','Activation walkthrough completed');
 await page.getByRole('button',{name:'Preview First-Time Configuration'}).click();
 checks.push({label:'setup preview link',ok:page.url().includes('/preview/super-admin/first-time-setup')});
}finally{await browser.close()}
console.log(JSON.stringify(checks,null,2));if(checks.some(x=>!x.ok))process.exitCode=1;
