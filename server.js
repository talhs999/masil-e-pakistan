import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const directory = process.env.SAAF_DATA || path.join(root, '.saaf-data');
mkdirSync(directory, { recursive: true });
const database = path.join(directory, 'reports.json');
const types = ['Garbage pile', 'Standing water', 'Water leak', 'Fire incident', 'Ambulance request'];
const sample = [
  ['Garbage pile', 'Waste beside the market entrance', 'Gulshan Market', 24.921, 67.092],
  ['Standing water', 'Water collecting beside the market', 'Gulshan Market', 24.9212, 67.0921],
  ['Water leak', 'Leaking pipe near the bus stop', 'Civic Centre', 24.901, 67.074]
];
let reports = existsSync(database) ? JSON.parse(readFileSync(database)) : sample.map(([type,title,place,lat,lon], i) => ({
  id: 'demo-' + i, type, title, place, lat, lon, stage: 'Open', seen: ['sample'],
  owner: null, before: '', after: '', sample: true, created: Date.now() - i * 60000
}));
const staticFiles = new Map(Object.entries({
  '/': ['index.html','text/html'], '/app.js': ['app.js','text/javascript'],
  '/style.css': ['style.css','text/css'], '/manifest.webmanifest': ['manifest.webmanifest','application/manifest+json'],
  '/sw.js': ['sw.js','text/javascript'], '/icon-192.png': ['icon-192.png','image/png'], '/icon-512.png': ['icon-512.png','image/png']
}));
function fail(message, status = 400) { throw Object.assign(new Error(message), {status}); }
async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 2_000_000) fail('Please use a smaller photo.', 413);
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString()); }
  catch { fail('Invalid request.'); }
}
function photo(value) {
  if (typeof value !== 'string' || !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/=]+$/.test(value)) fail('Please attach a photo.');
  return value;
}
function field(value, limit) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > limit) fail('Please check the report details.');
  return value.trim();
}
function update(items, body, user) {
  if (body.action === 'create') {
    const {lat,lon,type} = body;
    if (!types.includes(type) || !Number.isFinite(lat) || Math.abs(lat)>90 || !Number.isFinite(lon) || Math.abs(lon)>180) fail('Choose a valid location and issue.');
    items.unshift({id:randomUUID(), type, title:field(body.title,100),place:field(body.place,100),lat,lon,
      reporter:user, before:types.indexOf(type)<3 ? photo(body.photo) : '', after:'', owner:null, seen:[user], stage:'Open', sample:false, created:Date.now()});
    return;
  }
  const report = items.find(r=>r.id===body.id);
  if (!report) fail('Report unavailable.',404);
  if (report.stage==='Resolved') fail('This report has already been resolved.',409);
  if (body.action==='confirm') {
    if (!report.seen.includes(user)) report.seen.push(user);
  } else if (body.action==='claim') {
    if (report.owner && report.owner!==user) fail('Another volunteer has claimed this job.',409);
    report.owner=user; report.stage='In progress';
  } else if (body.action==='resolve') {
    if (body.demoOfficer !== true) fail('Open the demo officer workspace for completion review.',403);
    report.after=photo(body.photo); report.stage='Resolved';
  } else fail('Unknown action.');
}
const server=http.createServer(async (req,res)=>{
  try {
    const url=new URL(req.url,'http://localhost');
    if (url.pathname==='/api/reports') {
      const user=req.headers.cookie?.match(/(?:^|; )saaf=([a-f0-9-]{36})(?:;|$)/)?.[1] || randomUUID();
      res.setHeader('Set-Cookie','saaf='+user+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=2592000');
      res.setHeader('Cache-Control','no-store');
      if (req.method==='POST') {
        const body=await readBody(req);
        const next=structuredClone(reports);
        update(next,body,user);
        writeFileSync(database+'.tmp',JSON.stringify(next));
        renameSync(database+'.tmp',database);
        reports=next;
      } else if(req.method!=='GET') fail('Unsupported method.',405);
      res.setHeader('Content-Type','application/json');
      res.end(JSON.stringify(reports.map(({seen,owner,reporter,...report})=>({...report,confirmations:seen.length,confirmed:seen.includes(user),mine:owner===user,reportedByMe:reporter===user}))));
      return;
    }
    const asset=staticFiles.get(url.pathname);
    if(!asset || req.method!=='GET') fail('Page unavailable.',404);
    res.setHeader('Content-Type',asset[1]);
    res.end(readFileSync(path.join(root,'public',asset[0])));
  } catch(error) {
    res.writeHead(error.status || 500,{'Content-Type':'application/json'});
    res.end(JSON.stringify({error:error.status ? error.message : 'Could not save or load the report.'}));
  }
});
const port=Number(process.env.PORT || 4173);
server.listen(port,process.env.HOST || '127.0.0.1',()=>console.log('Saaf Karachi is running on port '+port));

