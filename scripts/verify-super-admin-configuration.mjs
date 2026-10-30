import {chromium} from 'playwright';
const browser=await chromium.launch({headless:true});
const base=process.env.NUWERAA_URL||'http://localhost:5173';
const page=await browser.newPage({viewport:{width:1280,height:900}});
try{
 await page.goto(base+'/#/preview/super-admin/15',{waitUntil:'networkidle'});
 await page.getByRole('button',{name:'Create Organization Structure'}).click();
 if(!page.url().includes('configure-structure'))throw Error('structure wizard link failed');
 await page.getByPlaceholder('e.g. Operations').fill('Operations');
 await page.getByRole('button',{name:'Add unit · Preview'}).click();
 if(await page.getByText('Operations',{exact:true}).count()===0)throw Error('unit preview missing');
 await page.getByPlaceholder('e.g. Customer Support').fill('Customer Support');
 await page.getByLabel('Parent OrganizationUnit').selectOption('unit-1');
 await page.getByRole('button',{name:'Add Team · Preview'}).click();
 if(await page.getByText('Team: Customer Support').count()!==1)throw Error('team preview missing');
 await page.getByRole('button',{name:'Continue to Data Sources'}).click();
 if(!page.url().includes('configure-source'))throw Error('source wizard link failed');
 await page.getByPlaceholder('Support Operations Source').fill('Support Operations Source');
 await page.getByLabel('Approved connector type').selectOption('Approved API connector');
 await page.getByLabel('Authorized source scope').selectOption('Organization-wide governance');
 await page.getByPlaceholder('Vault reference ID only').fill('demo-vault-ref');
 await page.getByRole('button',{name:'Add DRAFT source · Preview'}).click();
 if(await page.getByText('Support Operations Source',{exact:true}).count()!==1)throw Error('source draft not shown');
 if(await page.getByText('Not verified').count()!==5)throw Error('activation gate markers missing');
 await page.getByRole('button',{name:'Review & Launch'}).click();
 if(!page.url().endsWith('/17'))throw Error('review link failed');
 console.log('PASS Super Admin organization hierarchy + DRAFT data source preview');
}finally{await browser.close()}
