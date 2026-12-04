import {readFileSync,existsSync} from 'node:fs';
import assert from 'node:assert/strict';
import {origin,events,cities,guides} from '../src/config/rentals/content.mjs';
const paths=['/rentals/',...[...events,...cities,...guides].map(p=>`/rentals/${p.slug}/`)];
const titles=new Set(),descriptions=new Set();
for(const path of paths){
 const html=readFileSync(`dist-preview${path}index.html`,'utf8');
 assert.equal((html.match(/<h1[ >]/g)||[]).length,1,path+' needs one heading');
 assert(html.includes(`rel="canonical" href="${origin+path}"`),path+' canonical');
 assert(!html.includes('noindex'),path+' is indexable');
 const title=html.match(/<title>(.*?)<\/title>/s)?.[1];assert(title&&!titles.has(title),path+' unique title');titles.add(title);
 const description=html.match(/name="description" content="(.*?)"/s)?.[1];assert(description&&!descriptions.has(description),path+' unique description');descriptions.add(description);
 const data=JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);assert(data['@graph'].some(x=>x['@type']==='BreadcrumbList'));
 assert(html.includes('id="rental-form"')&&html.includes('name="date"'),path+' inquiry form');
 assert(html.includes('name="end_date"')&&html.includes('name="operator"')&&html.includes('name="size_mode"'),path+' rental details');
 assert((html.match(/data-step="/g)||[]).length===3,path+' three-step flow');
 assert.equal((html.match(/data-package="/g)||[]).length,3,path+' three package links');
 assert(html.includes('$2,400')&&html.includes('$4,000')&&html.includes('$5,000')&&html.includes('/ day'),path+' daily prices');
 assert(!html.includes('$1,500'),path+' no stale starting price');
 assert(html.indexOf('id="packages-heading"')<html.indexOf('id="rental-form"'),path+' packages above form');
 assert(html.includes('name="width" type="number" min="1" max="200" step="0.1"'),path+' decimal package sizes allowed');
 assert(html.includes('r-benefits')&&html.includes('24/7 support'),path+' support cards');
 assert(html.includes('Rental planning information'),path+' visible planning copy');
 assert(!/\bundefined\b|TODO|Lorem ipsum/.test(html),path+' unfinished text');
 for(const [,url] of html.matchAll(/(?:href|src)="(\/[^"]*)"/g)){
  const clean=url.split('#')[0].split('?')[0];if(!clean)continue;
  assert(existsSync('dist-preview'+clean+(clean.endsWith('/')?'index.html':'')),path+' broken link '+url);
 }
}
const sitemap=readFileSync('dist-preview/sitemap.xml','utf8');for(const path of paths)assert(sitemap.includes(origin+path));
assert(!readFileSync('dist-preview/index.html','utf8').includes('noindex,nofollow'));
assert(readFileSync('dist-preview/robots.txt','utf8').includes('sitemap.xml'));
console.log(`Verified ${paths.length} static rental pages: unique metadata, canonicals, structured data, forms, sitemap and all local asset/page links.`);

const rentalHtml=readFileSync('dist-preview/rentals/index.html','utf8');
const rentalScripts=[...rentalHtml.matchAll(/<script[^>]+src="([^"]+)"/g)].map(([,src])=>readFileSync('dist-preview'+src,'utf8')).join('');
assert(!rentalHtml.includes('r-preferences-panel')&&!rentalHtml.includes('r-preferences-open'),'Rental pages must not contain privacy prompts');

assert(rentalScripts.includes('https://yqckljruarvljtagcnas.supabase.co/functions/v1/axis-leads'),'Rental intake endpoint must be present in the published bundle');
