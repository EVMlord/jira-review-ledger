import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve,dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const directory=process.argv[2]?resolve(process.argv[2]):join(root,'remote/public');
const html=await readFile(join(directory,'index.html'),'utf8');
const css=await readFile(join(directory,'styles.css'),'utf8');
const preview=await readFile(join(directory,'demo-preview.svg'),'utf8');
const favicon=await readFile(join(directory,'favicon.svg'),'utf8');
assert.match(html,/<!doctype html>/i);
assert.match(html,/<html\b[^>]*lang=['"]en['"]/);
assert.equal((html.match(/<h1\b/g)||[]).length,1);
for(const tag of ['nav','main','footer']) assert.match(html,new RegExp('<'+tag+'\\b'));
assert.match(html,/name=['"]viewport['"]/);
assert.match(html,/name=['"]description['"]/);
assert.match(html,/rel=['"]canonical['"][^>]*href=['"]https:\/\/jira-review-ledger\.vercel\.app\/['"]|href=['"]https:\/\/jira-review-ledger\.vercel\.app\/['"][^>]*rel=['"]canonical['"]/);
for(const asset of ['styles.css','favicon.svg','demo-preview.svg']) assert.ok(html.includes(asset),asset);
const expected=JSON.parse(await readFile(join(root,'landing/fixtures/links.json'),'utf8')).stdout.trim().split('\n');
for(const url of expected) assert.ok(html.includes(`href="${url}"`),`Missing usable link: ${url}`);
assert.ok((html.match(/href=['"]https:\/\/youtu\.be\/2LxfYKuOrR8['"]/g)||[]).length>=2,'Video button and image link');
for(const state of ['current','stale','failed','missing']) {
  const fixture=JSON.parse(await readFile(join(root,`landing/fixtures/${state}.json`),'utf8'));
  assert.ok(html.includes(fixture.stdout.trim()),`Actual tested ${state} renderer is used`);
}
const video=JSON.parse(await readFile(join(root,'landing/fixtures/video.json'),'utf8'));
assert.ok(html.includes(video.stdout.trim()),'Actual tested video link is used');
assert.match(html,/illustrative example/i);
assert.match(html,/under review/i);
assert.match(html,/free evaluation/i);
assert.match(html,/authorized human/i);
assert.doesNotMatch(html,/<(?:script|iframe|form)\b|\bon\w+\s*=|(?:src|href)=['"]javascript:/i);
assert.doesNotMatch(css,/@import|url\(\s*['"]?https?:/i);
assert.match(css,/@media/);
assert.match(css,/:focus/);
for(const svg of [preview,favicon]) {
  assert.match(svg,/<svg\b/);
  assert.doesNotMatch(svg,/<(?:script|foreignObject|image)\b|\bon\w+\s*=/i);
}
const dimensions=preview.match(/viewBox=['"]0 0 ([\d.]+) ([\d.]+)['"]/);
assert.ok(dimensions,'Preview has an explicit viewBox');
assert.ok(Number(dimensions[1])>0 && Number(dimensions[2])>0,'Positive preview dimensions');
assert.ok(Math.abs(Number(dimensions[1])/Number(dimensions[2])-16/9)<0.0001,'16:9 preview aspect ratio');
console.log('PASS: artifact structure, canonical links, tested components, static-only resources and 16:9 preview');
