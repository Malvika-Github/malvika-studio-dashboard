"use strict";
const $=id=>document.getElementById(id);
let key="",repo="",state={},busy=false,avatarRef="",workerOn=false;
const MAX=8000000;
// Repository names are not credentials. Derive the default from the existing Pages host.
const owner=location.hostname.match(/^([a-z0-9-]+)\.github\.io$/i)?.[1];
if(owner)$("repo").value=owner+"/malvika-escapes-cloud-v10";
const validImage=new Set(["jpg","jpeg","png","heic","heif","webp","tiff","tif","bmp","gif","avif"]);
const validVideo=new Set(["mp4","mov","m4v","webm","mkv","avi","3gp"]);
function msg(t){$("notice").textContent=t}
function ext(f){return f.name.split(".").pop().toLowerCase()}
function encode(s){return btoa(String.fromCharCode(...new TextEncoder().encode(s)))}
function decoded(x){return new TextDecoder().decode(Uint8Array.from(atob(x.replace(/\s/g,"")),x=>x.charCodeAt(0)))}
async function api(path,method="GET",body){
 const r=await fetch("https://api.github.com"+path,{method,headers:{"Authorization":"Bearer "+key,"Accept":"application/vnd.github+json","Content-Type":"application/json","X-GitHub-Api-Version":"2022-11-28"},body:body===undefined?undefined:JSON.stringify(body),cache:"no-store",redirect:"error",credentials:"omit"});
 if(!r.ok){const err=new Error("GitHub request failed: "+r.status);err.code=r.status;throw err}
 return r.status===204?null:r.json()
}
const base=()=>"/repos/"+repo;
async function privateCheck(){const r=await api(base());if(!r.private||r.default_branch!=="main")throw Error("Select the private Malvika processing repository on main.")}
async function head(create=false){
 try{return (await api(base()+"/git/ref/heads/media")).object.sha}
 catch(e){if(e.code!==404||!create)throw e;const sha=(await api(base()+"/git/ref/heads/main")).object.sha;await api(base()+"/git/refs","POST",{ref:"refs/heads/media",sha});return sha}
}
async function put(path,content){
 let sha;try{sha=(await api(base()+"/contents/"+path+"?ref=media")).sha}catch(e){if(e.code!==404)throw e}
 await api(base()+"/contents/"+path,"PUT",{message:"Save private studio media",content,branch:"media",...(sha?{sha}:{})})
}
function file64(f){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onerror=()=>reject(Error("Unable to read file"));reader.onload=()=>resolve(String(reader.result).split(",")[1]);reader.readAsDataURL(f)})}
function validate(f,photo=false){if(f.size===0||f.size>MAX||!(validImage.has(ext(f))||(!photo&&validVideo.has(ext(f)))))throw Error("Unsupported or oversized file: "+f.name+". Limit 8 MB each.")}
async function dispatch(action,inputs={}){
 await privateCheck();
 await api(base()+"/actions/workflows/studio.yml/dispatches","POST",{ref:"main",inputs:{action,...inputs}});
 msg("Request submitted. Production runs in the cloud. Refresh in a minute.")
}
function link(label,url){const a=document.createElement("a");a.textContent=label;a.href=url;a.target="_blank";a.rel="noopener noreferrer";$("links").append(a)}
async function refresh(){
 const raw=await api(base()+"/contents/state.json?ref=main");state=JSON.parse(decoded(raw.content));
 const e=state.episode||{};
 $("flags").textContent=(state.paused?"Paused · ":"")+(state.active?"Public publishing enabled":"Private testing")+" · "+(state.auto_create?"Auto on":"Auto off");
 $("title").textContent=e.plan?.title||"No episode yet";
 $("details").textContent=[e.destination,e.format,({waiting_quota:"Waiting for free quota reset",generation_error:"Needs attention",generating:"Generating",ready:"Ready for review"}[e.status]||e.status),e.release&&"Release "+e.release].filter(Boolean).join(" · ");
 $("progress").max=e.plan?.scenes?.length||1;$("progress").value=e.clips||0;
 const notes=[e.note,e.error,e.retry_at&&"Next eligible check: "+new Date(e.retry_at).toLocaleString(),Number.isFinite(state.gpu?.remaining_seconds)&&"Last verified GPU balance: "+Math.round(state.gpu.remaining_seconds)+" seconds",state.pending&&"A second format is queued."].filter(Boolean);
 $("note").textContent=notes.join(" · ");
 $("links").replaceChildren();$("script").replaceChildren();$("history").replaceChildren();$("reviewed").checked=false;
 if(state.artifact)link("Download private preview ZIP","https://github.com/"+repo+"/actions/runs/"+Number(state.artifact.run)+"/artifacts/"+Number(state.artifact.id));
 if(/^[\w-]{11}$/.test(e.video_id||""))link("Open YouTube Studio video","https://studio.youtube.com/video/"+e.video_id+"/edit");
 link("View cloud job logs","https://github.com/"+repo+"/actions/workflows/studio.yml");
 for(const scene of e.plan?.scenes||[]){const p=document.createElement("p");p.textContent=scene.narration;$("script").append(p)}
 if(e.plan?.source){const p=document.createElement("p");p.textContent="Source: "+e.plan.source;$("script").append(p)}
 for(const item of (state.history||[]).slice(-12).reverse()){const li=document.createElement("li");li.textContent=[item.destination,item.status,item.release].filter(Boolean).join(" · ");$("history").append(li)}
 try{workerOn=(await api(base()+"/actions/variables/AUTO_RUN")).value==="YES";$("worker").textContent=workerOn?"Disable cloud worker":"Enable cloud worker"}catch{workerOn=false;$("worker").textContent="Manage worker in GitHub"}
 try{avatarRef=await head();await api(base()+"/contents/avatar.json?ref="+avatarRef);$("avatarstatus").textContent="Saved"}
 catch{avatarRef="";$("avatarstatus").textContent="No portrait saved"}
}
async function work(fn){if(busy)return;busy=true;document.querySelectorAll("button").forEach(b=>b.disabled=true);try{await fn()}catch(e){msg(e.message||"Operation failed")}finally{busy=false;document.querySelectorAll("button").forEach(b=>b.disabled=false)}}
$("loginform").addEventListener("submit",e=>{e.preventDefault();work(async()=>{repo=$("repo").value.trim();if(!/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(repo))throw Error("Enter owner/repository");key=$("token").value.trim();try{await privateCheck();await refresh()}catch(e){key="";$("token").value="";throw e}$("token").value="";$("login").hidden=true;$("studio").hidden=false;$("logout").hidden=false;msg("Connected to private studio")})});
$("logout").addEventListener("click",()=>{key="";state={};avatarRef="";location.reload()});
$("files").addEventListener("change",()=>$("filesinfo").textContent=Array.from($("files").files,f=>f.name+" ("+(f.size/1000000).toFixed(1)+" MB)").join(", ")||"Up to six files.");
$("avatarform").addEventListener("submit",e=>{e.preventDefault();work(async()=>{await privateCheck();const f=$("portrait").files[0];if(!f||!$("avatarconsent").checked)throw Error("Select a portrait and confirm consent");validate(f,true);await head(true);const name="avatar."+ext(f);await put(name,await file64(f));await put("avatar.json",encode(JSON.stringify({file:name})));avatarRef=await head();$("avatarstatus").textContent="Saved";$("portrait").value="";msg("Character reference saved in the private repository.")})});
$("create").addEventListener("submit",e=>{e.preventDefault();work(async()=>{await privateCheck();await refresh();if(state.episode&&!["scheduled","skipped"].includes(state.episode.status))throw Error("Finish or skip the current episode first.");
 const files=Array.from($("files").files),destination=$("destination").value.trim(),character=$("character").checked,vision=$("vision").checked;
 if(!destination&&!files.length)throw Error("Enter a destination or upload media.");if(files.length>6)throw Error("Maximum six files.");if(files.length&&!$("rights").checked)throw Error("Confirm media permission.");if(character&&!avatarRef)throw Error("Save a character reference first.");
 files.forEach(f=>validate(f));let batch="",ref=avatarRef;
 if(files.length){await head(true);batch=crypto.randomUUID();const names=[];for(const [i,f] of files.entries()){msg("Uploading "+(i+1)+" of "+files.length+" to private storage");const name=i+"."+ext(f);await put("batches/"+batch+"/"+name,await file64(f));names.push(name)}await put("batches/"+batch+"/manifest.json",encode(JSON.stringify({files:names})));ref=await head()}
 await dispatch("start",{destination,theme:$("theme").value,format:$("format").value,media_ref:ref,media_batch:batch,character:String(character),vision:String(vision)});
 $("files").value="";$("rights").checked=false;
})});
$("refresh").addEventListener("click",()=>work(async()=>{await refresh();msg("Status refreshed")}));
document.querySelectorAll("[data-action]").forEach(b=>b.addEventListener("click",()=>work(async()=>{
 const action=b.dataset.action,e=state.episode||{},args={};
 if(action==="advance"&&e.status==="waiting_quota"&&Date.parse(e.retry_at)>Date.now()){msg("Waiting for free quota reset. The cloud worker will resume when eligible.");return}
 if(["pilot","approve"].includes(action)){if(!$("reviewed").checked||!e.digest)throw Error("Review the finished preview and check the confirmation.");Object.assign(args,{episode_id:e.id,review_hash:e.digest,confirm:"REVIEWED"})}
 if(action==="activate"){if(!confirm("Enable public scheduling only after reviewing the processed private YouTube pilot?"))return;args.confirm="ENABLE PUBLIC"}
 if(action==="skip"){if(!e.id||!confirm("Skip this episode?"))return;args.episode_id=e.id}
 if(action==="enable-auto"){if(!confirm("Enable automatic destination generation within free allowances?"))return;Object.assign(args,{confirm:"ENABLE GENERATION",format:$("format").value,character:String($("character").checked),media_ref:avatarRef})}
 if(action==="pause"&&!confirm("Pause new scheduling and automatic generation? Already scheduled videos are unaffected."))return;
 await dispatch(action,args)
})));

$("worker").addEventListener("click",()=>work(async()=>{await privateCheck();if(!confirm(workerOn?"Disable scheduled checks?":"Enable scheduled generation/review checks within free allowances?"))return;await api(base()+"/actions/variables/AUTO_RUN","PATCH",{name:"AUTO_RUN",value:workerOn?"NO":"YES"});await refresh();msg("Cloud worker setting updated.")}));
