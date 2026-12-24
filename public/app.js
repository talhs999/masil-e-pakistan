const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const types=['Garbage pile','Standing water','Water leak','Fire incident','Ambulance request'];
const coords={'Gulshan Market':[24.921,67.092],'Civic Centre':[24.901,67.074]};
let reports=[],filter='All issues',all=false,role='',active='',orgs=JSON.parse(localStorage.getItem('saafOrgs')||'[]');
function dialog(title,content){$('dt').textContent=title;$('body').innerHTML=content;$('err').textContent='';if(!$('modal').open)$('modal').showModal()}
function button(label,action,id=''){return '<button data-action="'+action+'" data-id="'+esc(id)+'">'+esc(label)+'</button>'}
function card(r){return '<button class="card" data-action="ticket" data-id="'+esc(r.id)+'"><span class="symbol '+(r.type.includes('water')||r.type==='Water leak'?'water':'')+'">'+({'Garbage pile':'♻','Water leak':'◈','Standing water':'≈','Fire incident':'△','Ambulance request':'✚'}[r.type])+'</span><span><small>'+esc(r.type)+' · '+esc(r.stage)+'</small><strong>'+esc(r.title)+'</strong><span class="meta">'+esc(r.place)+(r.sample?' · Sample ticket':'')+'</span></span><span class="arrow">›</span></button>'}
function paint(){
 const list=reports.filter(r=>filter==='All issues'||(filter==='My reports'?r.reportedByMe:filter==='Waste'?r.type===types[0]:filter==='Water'?types.slice(1,3).includes(r.type):types.slice(3).includes(r.type)));
 $('reports').innerHTML=(all?list:list.slice(0,3)).map(card).join('')||'<p>No reports in this view.</p>';
 $('more').hidden=list.length<=3;$('more').textContent=all?'Show recent':'View all reports';
 ['Open','In progress','Resolved'].forEach((s,i)=>$(['open','progress','done'][i]).textContent=reports.filter(r=>r.stage===s).length);
 $('filters').innerHTML=['All issues','My reports','Waste','Water','Emergency'].map(s=>'<button data-action="filter" data-id="'+s+'" aria-pressed="'+(s===filter)+'">'+s+'</button>').join('');
 const admin=role==='Admin';
 $('deskContent').innerHTML='<div class="deskbox"><h2>'+esc(role||'Organization access')+'</h2>'+(!role?button('Register organization','register')+button('Demo sign-in','login'):button('Leave workspace','logout'))+'</div>'+
 (role?'<div class="deskbox"><h2>'+(admin?'Organization applications':'Report inbox')+'</h2>'+(admin?(orgs.map((o,i)=>'<p><strong>'+esc(o.name)+'</strong> · '+esc(o.service)+' · '+esc(o.area)+' · '+esc(o.status)+' '+(o.status==='Pending'?button('Approve','approve',i):'')+'</p>').join('')||'No applications yet.'):reports.map(card).join(''))+'</div>':'');
}
async function api(body){const response=await fetch('/api/reports',body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});const data=await response.json();if(!response.ok)throw Error(data.error);reports=data;paint()}
function choose(){dialog('Report karein','<p>Choose the issue on your street.</p><div class="grid">'+types.map(t=>button(t,'newType',t)).join('')+'</div>')}
function form(t){const emergency=types.indexOf(t)>2;
 dialog(t,(emergency?'<div class="warning">Emergency service · demo preview. Submitting a ticket does not contact responders.</div>'+button('Preview service contact','preview',t):'')+
 '<form id="create"><label>Short description<input name="title" maxlength="100" required></label><label>Area<select name="area">'+Object.keys(coords).map(a=>'<option>'+a+'</option>').join('')+'</select></label><label>Nearest landmark<input name="place" required maxlength="70"></label>'+(!emergency?'<label>Site photo<input name="file" type="file" accept="image/*" required></label>':'')+'<button class="primary">Submit report</button></form>');active=t}
async function photo(file){const bitmap=await createImageBitmap(file);const cv=document.createElement('canvas'),scale=Math.min(1,1024/Math.max(bitmap.width,bitmap.height));cv.width=Math.max(1,bitmap.width*scale);cv.height=Math.max(1,bitmap.height*scale);cv.getContext('2d').drawImage(bitmap,0,0,cv.width,cv.height);bitmap.close();return cv.toDataURL('image/jpeg',.76)}
function ticket(id){const r=reports.find(v=>v.id===id);if(!r)return;active=id;
 const desk=location.hash==='#desk'&&role&&role!=='Admin';
 const pics=[['Before',r.before],['After',r.after]].filter(p=>p[1]).map(([l,p])=>'<p>'+l+'</p><img class="evidence" alt="'+l+' site photo" src="'+esc(p)+'">').join('');
 dialog(r.title,'<small>'+esc(r.type)+' · '+esc(r.stage)+'</small><p>'+esc(r.place)+' · '+r.confirmations+' sighting(s)</p>'+pics+(r.sample?'<small>Sample ticket</small>':'')+
 (r.stage!=='Resolved'?'<div class="actions">'+(!r.confirmed?button('Confirm sighting','confirm',id):'')+(r.stage==='Open'&&!types.slice(3).includes(r.type)?button('Claim job','claim',id):'')+'</div>'+(desk?'<form id="resolve"><label>Completion evidence<input type="file" name="file" accept="image/*" required></label><button class="primary">Confirm resolution</button></form>':''):'')+
 reports.filter(v=>v.id!==id&&v.type!==r.type&&Math.hypot(v.lat-r.lat,v.lon-r.lon)<.0009).map(v=>'<div class="related">Nearby issue '+button(v.title,'ticket',v.id)+'</div>').join(''))}
function saveOrgs(){localStorage.setItem('saafOrgs',JSON.stringify(orgs));paint()}
document.addEventListener('click',async e=>{const el=e.target.closest('[data-action]');if(!el)return;const {action,id}=el.dataset;
 try{switch(action){
 case 'filter':filter=id;all=false;paint();break;
 case 'newType':form(id);break;
 case 'preview':$('err').textContent=id+' contact preview. No live service connected.';break;
 case 'ticket':ticket(id);break;
 case 'confirm':case 'claim':await api({action,id});ticket(id);break;
 case 'register':dialog('Register organization','<form id="registerForm"><label>Organization name<input name="name" required maxlength="80"></label><label>Service<select name="service"><option>Sanitation</option><option>Water</option><option>Emergency support</option></select></label><label>Coverage area<input name="area" required></label><label>Contact email<input name="contact" type="email" required></label><small>Demo applications are saved in this browser.</small><button>Submit application</button></form>');break;
 case 'login':dialog('Demo sign-in','<p>Select a demo workspace.</p><div class="grid">'+['Officer','Admin',...orgs.filter(o=>o.status==='Approved').map(o=>o.name+' · Officer')].map(s=>button(s,'role',s)).join('')+'</div>');break;
 case 'role':role=id;$('modal').close();paint();break;
 case 'logout':role='';paint();break;
 case 'approve':orgs[Number(id)].status='Approved';saveOrgs();break;
 }}catch(err){$('err').textContent=err.message}});
document.addEventListener('submit',async e=>{e.preventDefault();const f=e.target,d=new FormData(f),submit=f.querySelector('button');submit.disabled=true;
 try{if(f.id==='registerForm'){orgs.push({...Object.fromEntries(d),status:'Pending'});saveOrgs();dialog('Application received','<p>Your demo application is pending admin review.</p>');return}
 if(f.id==='create'){const area=d.get('area'),[lat,lon]=coords[area];await api({action:'create',type:active,title:d.get('title'),place:d.get('place')+', '+area,lat,lon,photo:d.get('file')?await photo(d.get('file')):''});ticket(reports[0].id)}
 if(f.id==='resolve'){await api({action:'resolve',id:active,demoOfficer:true,photo:await photo(d.get('file'))});ticket(active)}
 }catch(error){$('err').textContent=error.message}finally{submit.disabled=false}});
function route(){const desk=location.hash==='#desk';$('home').hidden=desk;$('desk').hidden=!desk;document.querySelectorAll('nav a').forEach(a=>a.setAttribute('aria-current',a.hash===(desk?'#desk':'#home')?'page':'false'));paint()}
$('new').onclick=choose;$('close').onclick=()=>$('modal').close();$('more').onclick=()=>{all=!all;paint()};$('area').onchange=()=>{$('points').innerHTML=($('area').selectedIndex?['Water · Community kiosk','Shade · Civic courtyard']:['Water · Market refill point','Shade · Market courtyard']).map(s=>'<div class="point">'+s+'</div>').join('')};$('area').onchange();
window.onhashchange=route;route();api().catch(e=>$('reports').textContent=e.message);setInterval(()=>{if(!document.hidden&&!$('modal').open)api().catch(()=>{})},15000);
function drawCity(){
 const canvas=$('cityArt'),w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
 canvas.width=w*2;canvas.height=h*2;const c=canvas.getContext('2d');c.scale(2,2);c.translate(w/2,h*.55);const scale=Math.min(w/410,h/200);c.scale(scale,scale);
 function poly(pts,color){c.fillStyle=color;c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fill()}
 function oval(x,y,rx,ry,color){c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fill()}
 oval(90,-52,44,44,'#efce75');
 for(let i=0;i<15;i++){const x=-195+i*27,y=22-(i*19%52);c.fillStyle='#abc099';c.fillRect(x,y,20,54-y);for(let j=y+6;j<48;j+=10){c.fillStyle='#e2e9ca';c.fillRect(x+4,j,4,4);c.fillRect(x+12,j,4,4)}}
 poly([[-188,52],[-26,11],[187,52],[25,99]],'#91ac79');
 for(let i=0;i<3;i++){let z=i*5;poly([[-82+z,50-z],[1,25-z],[88-z,46-z],[2,73-z]],'#f4efd3');poly([[-82+z,50-z],[2,73-z],[2,78-z],[-82+z,55-z]],'#8ea484');poly([[2,73-z],[88-z,46-z],[88-z,51-z],[2,78-z]],'#456f53')}
 oval(1,-25,29,29,'#f8f3dc');poly([[-58,36],[-51,-18],[3,-29],[3,54]],'#f7f1da');poly([[3,-29],[54,-16],[64,37],[3,54]],'#c2c7a5');
 for(const [x,y] of [[-27,13],[28,15]]){poly([[x-8,y+22],[x-8,y],[x,y-12],[x+8,y],[x+8,y+19]],'#446450')}
 for(const [x,y] of [[-130,46],[113,51],[147,42],[-103,59],[-151,35]]){c.fillStyle='#667951';c.fillRect(x-2,y-20,4,20);oval(x,y-21,9,16,'#456f53')}
}
new ResizeObserver(drawCity).observe($('cityArt'));
