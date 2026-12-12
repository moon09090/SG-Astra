// Automatic attendance: batch schedule + classroom radius, student check-ins, auto Present/Absent, Locate Student (class hours only).
(()=>{
const DAYS=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
const plug=()=>{try{const c=window.Capacitor,p=c&&c.Plugins&&c.Plugins.LineIde;return p&&c.isNativePlatform&&c.isNativePlatform()?p:null}catch(x){return null}};
const pad=n=>String(n).padStart(2,"0"),hm=m=>pad(Math.floor(m/60))+":"+pad(m%60);
const h12=m=>{const h=Math.floor(m/60),a=h>=12?"PM":"AM";return((h+11)%12+1)+":"+pad(m%60)+" "+a};
const toMin=s=>{const m=/^(\d{1,2}):(\d{2})$/.exec(s||"");return m?(+m[1])*60+(+m[2]):null};
const isStaff=()=>S.r=="admin"||S.r=="teacher";
const sch=b=>b&&b.sch&&b.sch.on&&b.sch.days&&b.sch.days.length&&b.loc&&b.loc.lat!=null?b.sch:null;
function winInfo(b,now){const s=sch(b);if(!s)return{on:false};const d=new Date(now),min=d.getHours()*60+d.getMinutes()+d.getSeconds()/60,day=s.days.includes(d.getDay()),st=s.st,en=s.st+s.dur,gr=s.grace||10;
 return{on:true,today:day,active:day&&min>=st-3&&min<=en,before:day&&min<st-3,after:day&&min>en,pastGrace:day&&min>=st+gr,st,en,gr}}
function dist(a,b,c,d){const R=6371000,t=x=>x*Math.PI/180,dl=t(c-a),dn=t(d-b),q=Math.sin(dl/2)**2+Math.cos(t(a))*Math.cos(t(c))*Math.sin(dn/2)**2;return 2*R*Math.asin(Math.min(1,Math.sqrt(q)))}
const evalOk=(b,d,acc)=>d-Math.min(acc||0,25)<=b.loc.r;
const ago=t=>{if(!t)return"–";const s=Math.max(0,Math.round((Date.now()-t)/1000));return s<60?s+"s ago":s<3600?Math.round(s/60)+" min ago":Math.round(s/3600)+" h ago"};
const nm=id=>{const s=(db.students||[]).find(x=>x.id==id);return s?s.name:id};
const getPos=()=>new Promise(res=>{if(!navigator.geolocation)return res(null);navigator.geolocation.getCurrentPosition(p=>res(p),()=>res(null),{enableHighAccuracy:true,timeout:9000,maximumAge:5000})});

// ---------- automatic marking (runs on staff phones; the cloud function does the same on the server)
function finalize(now,canDo){db.atts=db.atts||{};const T=today(),ch=db.checkins||[];let n=0;
 (db.batches||[]).forEach(b=>{if(!canDo(b))return;const w=winInfo(b,now);if(!w.on||!w.active)return;
  (b.sids||[]).forEach(sid=>{const k=T+"|"+b.id+"|"+sid,src=db.atts[k];if(src=="m")return;const c=ch.find(x=>x._k==T+"_"+b.id+"_"+sid),cur=db.att[k];
   if(c&&c.ok){if(cur!==1){db.att[k]=1;db.atts[k]="a";n++}}
   else if(w.pastGrace&&cur===undefined){db.att[k]=0;db.atts[k]="a";n++}})});
 if(n)sv();return n}
function cleanup(now){let ch=0;const cut=new Date(now-7*864e5).toISOString().slice(0,10);
 const a=(db.checkins||[]).length;db.checkins=(db.checkins||[]).filter(c=>c.date>=cut);ch+=a-db.checkins.length;
 const b=(db.locreq||[]).length;db.locreq=(db.locreq||[]).filter(r=>r.until>now-3600e3);ch+=b-db.locreq.length;
 const c=(db.live||[]).length;db.live=(db.live||[]).filter(l=>l.ut>now-3600e3);ch+=c-db.live.length;if(ch)sv()}

// ---------- student phone
let lastChk={},busy=false,lastSig="";
const myBatches=()=>S.u?(db.batches||[]).filter(b=>(b.sids||[]).includes(S.u.id)&&sch(b)):[];
async function stuTick(force){if(S.r!="student"||!S.u||!window.Sync||!Sync.isOn()||busy)return;const now=Date.now(),T=today(),mine=myBatches(),act=mine.filter(b=>winInfo(b,now).active);
 attSchedule();
 const need=(db.locreq||[]).filter(r=>r.sid==S.u.id&&r.until>now&&(b=>b&&winInfo(b,now).active)((db.batches||[]).find(x=>x.id==r.bid)));
 if(!act.length&&!need.length)return;if(!force&&!need.length&&act.every(b=>now-(lastChk[b.id]||0)<4*60e3))return;
 busy=true;try{const pos=await getPos();if(!pos)return;const la=+pos.coords.latitude.toFixed(6),ln=+pos.coords.longitude.toFixed(6),ac=Math.round(pos.coords.accuracy);
  act.forEach(b=>{const d=dist(la,ln,b.loc.lat,b.loc.lng),id=T+"_"+b.id+"_"+S.u.id,f={bid:b.id,sid:S.u.id,date:T,lat:la,lng:ln,acc:ac,dist:Math.round(d),ok:evalOk(b,d,ac),ut:now,src:"app"};
   const c=(db.checkins||[]).find(x=>x._k==id);if(c)Object.assign(c,f);else db.checkins.push(Object.assign({_k:id},f));lastChk[b.id]=now});
  need.forEach(r=>{const f={sid:S.u.id,bid:r.bid,lat:la,lng:ln,acc:ac,ut:now},l=(db.live||[]).find(x=>x._k==S.u.id);if(l)Object.assign(l,f);else db.live.push(Object.assign({_k:S.u.id},f))});
  sv();R()}finally{busy=false}}
async function attSchedule(){const p=plug();if(S.r!="student"||!p||!p.scheduleAttendance||!S.u)return;
 const w=myBatches().map(b=>({bid:b.id,days:b.sch.days,st:b.sch.st,dur:b.sch.dur,lat:b.loc.lat,lng:b.loc.lng,r:b.loc.r}));const sig=JSON.stringify(w);if(sig===lastSig)return;lastSig=sig;
 try{if(!w.length){p.cancelAttendance&&p.cancelAttendance();return}const a=await Sync.authInfo();await p.scheduleAttendance({windows:sig,token:a.token,refresh:a.refresh,apiKey:a.apiKey,project:a.project,sid:S.u.id})}catch(x){lastSig=""}}
async function attAllow(){const p=plug();if(!p)return;try{let r=await p.requestLocation();if(r&&r.granted&&p.requestBackgroundLocation)r=await p.requestBackgroundLocation();S.attPerm=r}catch(x){}try{S.attPerm=await p.locationState()}catch(x){}lastSig="";attSchedule();R()}
function attStudentCard(){const sid=S.r=="parent"?(S.u&&S.u.id):(S.r=="student"&&S.u?S.u.id:null);if(!sid)return"";const now=Date.now(),T=today();
 const mine=(db.batches||[]).filter(b=>(b.sids||[]).includes(sid)&&sch(b));if(!mine.length)return"";const p=plug();
 if(S.r=="student"&&p&&S.attPerm===undefined){S.attPerm=null;p.locationState().then(r=>{S.attPerm=r;R()}).catch(()=>{S.attPerm={granted:true,background:true}})}
 const rows=mine.map(b=>{const w=winInfo(b,now),k=T+"|"+b.id+"|"+sid,v=db.att[k],c=(db.checkins||[]).find(x=>x._k==T+"_"+b.id+"_"+sid);let st;
  if(!w.today)st="No class today";else if(w.before)st="Starts at "+h12(w.st);
  else if(v===1)st="✅ Present"+(db.atts[k]=="a"?" <small class='mut'>(automatic)</small>":"");else if(v===0)st="❌ Absent"+(db.atts[k]=="a"?" <small class='mut'>(automatic)</small>":"");
  else if(w.active)st=c?(c.ok?"✅ Inside the classroom area ("+c.dist+" m)":"❌ Outside the classroom area ("+c.dist+" m) — please come to class"):"📡 Checking your location…";else st="Class ended";
  return`<div class="row nw"><span style="flex:3"><b>${e(b.name)}</b><br><small class="mut">${DAYS.filter((d,i)=>b.sch.days.includes(i)).join(" ")} · ${h12(b.sch.st)}</small></span><span style="flex:4;text-align:right">${st}</span></div>`}).join("");
 const lr=(db.locreq||[]).filter(r=>r.sid==sid&&r.until>now);
 const needPerm=S.r=="student"&&p&&S.attPerm&&!(S.attPerm.granted&&S.attPerm.background);
 return`<div class="card attc"><h3>📍 Class attendance</h3>${rows}${S.r=="student"?`<div class="chips" style="margin-top:8px"><button class="g" onclick="attCheckNow()">Check in now</button></div>`:""}
 ${lr.length?`<small class="mut">📍 A teacher asked to see your location during class hours. It is shared only until ${new Date(lr[0].until).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})}.</small>`:""}
 ${needPerm?`<div class="note"><b>Automatic attendance needs your location</b><br><small>SG Astra uses your phone’s location <b>only during your batch hours</b> to check whether you are at the classroom, and marks you Present or Absent automatically. Teachers can see where you are only during batch hours. To work when the app is closed, Android asks you to choose “Allow all the time”.</small><br><button style="margin-top:8px" onclick="attAllow()">Allow location</button></div>`:""}</div>`}
function attCheckNow(){stuTick(true)}

// ---------- locate student (staff)
function attLocate(bid,sid){const b=(db.batches||[]).find(x=>x.id==bid),w=b?winInfo(b,Date.now()):{};if(!w.active){S.msg="🔒 Location is off outside class hours, to protect privacy.";return R()}
 const id=bid+"_"+sid,now=Date.now();let r=(db.locreq||[]).find(x=>x._k==id);const f={bid,sid,by:S.u.id,t:now,until:now+10*60e3};if(r)Object.assign(r,f);else db.locreq.push(Object.assign({_k:id},f));
 S.locOpen={bid,sid};sv();R()}
function attLocateStop(){const o=S.locOpen;if(o){db.locreq=(db.locreq||[]).filter(r=>r._k!=o.bid+"_"+o.sid);db.live=(db.live||[]).filter(l=>l.sid!=o.sid);sv()}S.locOpen=null;R()}
function liveCard(){const o=S.locOpen;if(!o)return"";const b=(db.batches||[]).find(x=>x.id==o.bid),w=b?winInfo(b,Date.now()):{},l=(db.live||[]).find(x=>x.sid==o.sid);
 if(!w.active)return`<div class="card"><b>🔒 Location is off</b><br><small class="mut">Class hours ended, so live location is switched off.</small><button class="g" onclick="attLocateStop()">Close</button></div>`;
 const mk=[{lat:b.loc.lat,lng:b.loc.lng,label:"Classroom",color:"#22c55e"}];if(l&&l.lat!=null)mk.push({lat:l.lat,lng:l.lng,label:nm(o.sid),color:"#ef4444"});
 const mid=l&&l.lat!=null?{lat:(l.lat+b.loc.lat)/2,lng:(l.lng+b.loc.lng)/2}:{lat:b.loc.lat,lng:b.loc.lng},d=l&&l.lat!=null?dist(l.lat,l.lng,b.loc.lat,b.loc.lng):null;
 const span=d?Math.max(d*1.6,150):200,z=Math.max(12,Math.min(17,Math.floor(Math.log2(40075016*Math.cos(mid.lat*Math.PI/180)*300/(span*256)))));
 return`<div class="card sosx"><h3>📍 ${e(nm(o.sid))} — live location</h3>${l&&l.lat!=null?`<div class="sosm">${d!=null?"📏 "+(d>=1000?(d/1000).toFixed(1)+" km":Math.round(d)+" m")+" from the classroom · ":""}🎯 ±${l.acc||"?"} m · updated <span data-ut="${l.ut}">${ago(l.ut)}</span></div>`:`<div class="sosm">⏳ Waiting for the student’s phone to answer… If their app is closed this can take 5–10 minutes.</div>`}
 <div class="smap">${miniMap({lat:mid.lat,lng:mid.lng,markers:mk,circles:[{lat:b.loc.lat,lng:b.loc.lng,r:b.loc.r,color:"#22c55e"}],z,w:300,h:240})}</div>
 <div class="chips" style="margin-top:8px">${l&&l.lat!=null?`<button class="g" onclick="sosMaps2(${l.lat},${l.lng})">Open in Maps</button>`:""}<button class="g" onclick="attLocate('${o.bid}','${o.sid}')">Refresh request</button><button class="g" onclick="attLocateStop()">Stop</button></div><small class="mut">Visible only during this batch’s class hours.</small></div>`}
function sosMaps2(la,ln){const u=`https://www.google.com/maps/search/?api=1&query=${la},${ln}`,p=plug();if(p&&p.openUrl)p.openUrl({url:u});else window.open(u,"_blank")}

// ---------- teacher: Attend tab (manual + automatic)
function rowFor(b,sid,T,w){const k=T+"|"+b.id+"|"+sid,v=db.att[k],c=(db.checkins||[]).find(x=>x._k==T+"_"+b.id+"_"+sid),src=db.atts[k];
 let badge="";if(sch(b)){if(src=="a")badge=v===1?`<span class="atb ok">Auto ✓${c?" "+c.dist+" m":""}</span>`:`<span class="atb bad">Auto ✗${c?" "+c.dist+" m":" no signal"}</span>`;else if(src=="m")badge=`<span class="atb">Manual</span>`;else if(c)badge=c.ok?`<span class="atb ok">Inside ${c.dist} m</span>`:`<span class="atb bad">Outside ${c.dist} m</span>`}
 const loc=sch(b)&&w.active&&v!==1?`<button class="g sq" onclick="attLocate('${b.id}','${sid}')">📍 Locate</button>`:"";
 return`<div class="row nw"><label style="flex:3"><input type="checkbox" ${v===1?"checked":""} onchange="attMark('${b.id}','${sid}',this.checked)"> ${e(nm(sid))}</label>${badge}${loc}</div>`}
function attMark(bid,sid,on){db.atts=db.atts||{};const k=today()+"|"+bid+"|"+sid;db.att[k]=on?1:0;db.atts[k]="m";sv();R()}
function attendV(){const T=today(),now=Date.now(),mine=(db.batches||[]).filter(b=>S.r=="admin"||b.tid==S.u.id);
 return`${liveCard()}<div class="card"><h3>Attendance — ${T}</h3><small class="mut">With automatic attendance ON, students inside the classroom radius are marked Present at batch start and the rest Absent. You can still tap a name to override.</small></div>`+
 (mine.map(b=>{const w=winInfo(b,now),on=sch(b),P=(b.sids||[]).filter(s=>db.att[T+"|"+b.id+"|"+s]===1).length;
  return`<div class="card"><h3>${e(b.name)} <small class="mut">${P}/${(b.sids||[]).length} present</small></h3>${on?`<small class="mut">🤖 Auto · ${DAYS.filter((d,i)=>b.sch.days.includes(i)).join(" ")} ${h12(b.sch.st)}–${h12(b.sch.st+b.sch.dur)} · radius ${b.loc.r} m · ${w.active?"<b style='color:#4ade80'>class is live</b>":w.today?(w.before?"starts soon":"ended"):"no class today"}</small>`:`<small class="mut">Automatic attendance is off for this batch (the admin can turn it on).</small>`}
  ${(b.sids||[]).map(s=>rowFor(b,s,T,w)).join("")||"<small class='mut'>No students.</small>"}</div>`}).join("")||`<div class="card"><small class="mut">No batches yet.</small></div>`)}

// ---------- admin: Auto Attendance settings
function attAdminV(){const now=Date.now(),T=today();
 return`${liveCard()}<div class="card"><h3>📍 Auto attendance settings</h3><small class="mut">Pick the days and time, then stand in the classroom and tap “Use my current location”. Students within the radius are marked Present when the batch starts; everyone else is marked Absent after the grace time.</small></div>`+
 ((db.batches||[]).map(b=>{const s=b.sch||{on:false,days:[1,2,3,4,5],st:960,dur:60,grace:10},l=b.loc||{lat:null,lng:null,r:100},w=winInfo(b,now),t=(db.teachers||[]).find(x=>x.id==b.tid);
  const P=(b.sids||[]).filter(x=>db.att[T+"|"+b.id+"|"+x]===1).length,A=(b.sids||[]).filter(x=>db.att[T+"|"+b.id+"|"+x]===0).length;
  return`<div class="card"><h3>${e(b.name)} <small class="mut">${t?e(t.name):""} · ${(b.sids||[]).length} students</small></h3>
  <label class="row nw"><span style="flex:3">Automatic attendance</span><input type="checkbox" ${s.on?"checked":""} onchange="attSet('${b.id}','on',this.checked)"></label>
  <div class="chips wrap">${DAYS.map((d,i)=>`<button class="${s.days.includes(i)?"":"g"}" onclick="attSet('${b.id}','day',${i})">${d}</button>`).join("")}</div>
  <div class="aifs"><div class="aif"><label>Start time</label><input type="time" value="${hm(s.st)}" onchange="attSet('${b.id}','st',this.value)"></div><div class="aif"><label>Length (minutes)</label><input type="number" min="10" max="480" value="${s.dur}" onchange="attSet('${b.id}','dur',this.value)"></div>
  <div class="aif"><label>Radius (metres)</label><input type="number" min="20" max="1000" value="${l.r}" onchange="attSet('${b.id}','r',this.value)"></div><div class="aif"><label>Absent after (minutes)</label><input type="number" min="1" max="60" value="${s.grace||10}" onchange="attSet('${b.id}','grace',this.value)"></div></div>
  <div class="chips" style="margin-top:8px"><button onclick="attHere('${b.id}')">📍 Use my current location as the classroom</button></div>
  ${l.lat!=null?`<div class="smap" style="margin-top:8px">${miniMap({lat:l.lat,lng:l.lng,markers:[{lat:l.lat,lng:l.lng,label:"Classroom",color:"#22c55e"}],circles:[{lat:l.lat,lng:l.lng,r:l.r,color:"#22c55e"}],z:17,w:300,h:190})}<small class="mut">${l.lat.toFixed(5)}, ${l.lng.toFixed(5)}${l.acc?" · ±"+l.acc+" m":""}</small></div>`:`<small class="mut">Classroom location not set yet.</small>`}
  ${s.on&&sch(b)?`<div class="sosm" style="margin-top:8px">${w.active?"🟢 Class is live · ":""}Today: <b style="color:#4ade80">${P} present</b> · <b style="color:#f87171">${A} absent</b>${A?`<div class="chips">${(b.sids||[]).filter(x=>db.att[T+"|"+b.id+"|"+x]===0).slice(0,12).map(x=>`<button class="g sq" onclick="attLocate('${b.id}','${x}')">📍 ${e(nm(x))}</button>`).join("")}</div>`:""}</div>`:""}</div>`}).join("")||`<div class="card"><small class="mut">No batches yet. Teachers create batches in their Batches tab.</small></div>`)}
function attSet(bid,k,v){const b=(db.batches||[]).find(x=>x.id==bid);if(!b)return;b.sch=b.sch||{on:false,days:[1,2,3,4,5],st:960,dur:60,grace:10};b.loc=b.loc||{lat:null,lng:null,r:100};
 if(k=="on")b.sch.on=!!v;else if(k=="day"){const d=+v,i=b.sch.days.indexOf(d);if(i>=0)b.sch.days.splice(i,1);else b.sch.days.push(d);b.sch.days.sort()}
 else if(k=="st"){const m=toMin(v);if(m!=null)b.sch.st=m}else if(k=="dur")b.sch.dur=Math.max(10,Math.min(480,Math.round(+v)||60));else if(k=="grace")b.sch.grace=Math.max(1,Math.min(60,Math.round(+v)||10));else if(k=="r")b.loc.r=Math.max(20,Math.min(1000,Math.round(+v)||100));
 sv();if(k=="on"||k=="day")R();else{clearTimeout(attSet.t);attSet.t=setTimeout(R,600)}   // never redraw the moment a field loses focus: it would swallow the next tap
}
async function attHere(bid){if(!(db.batches||[]).some(x=>x.id==bid))return;S.msg="Getting your location…";R();const pos=await getPos();
 if(!pos){S.msg="Couldn’t get your location. Turn on GPS and allow location, then try again.";return R()}
 const b=(db.batches||[]).find(x=>x.id==bid);if(!b)return;   // look it up again: a live update may have replaced the data while we waited
 b.loc=b.loc||{lat:null,lng:null,r:100};b.loc.lat=+pos.coords.latitude.toFixed(6);b.loc.lng=+pos.coords.longitude.toFixed(6);b.loc.acc=Math.round(pos.coords.accuracy);S.msg="Classroom location saved ✅ (±"+b.loc.acc+" m)";sv();R()}

setInterval(()=>{if(!window.Sync||!Sync.isOn())return;const now=Date.now();
 if(S.r=="admin")finalize(now,()=>true);else if(S.r=="teacher"&&S.u)finalize(now,b=>b.tid==S.u.id);
 if(S.r=="admin"&&Math.floor(now/15000)%40==0)cleanup(now);
 if(isStaff()&&S.locOpen){document.querySelectorAll("[data-ut]").forEach(n=>n.textContent=ago(+n.dataset.ut))}},15000);
setInterval(()=>stuTick(false),15000);
Object.assign(window,{SGA_ATT:{winInfo,dist,evalOk,finalize,sch},attendV,attAdminV,attStudentCard,attCheckNow,attAllow,attLocate,attLocateStop,attMark,attSet,attHere,sosMaps2});
})();
