let shared=null
function isOwner(){return shared?!!shared.members?.[state.user]?.owner:state.user===0}
async function trashRecipe(i,restore=false){
 if(!isOwner())return
 if(!restore&&!confirm(t('Delete this recipe for everyone? Past meals and photos are kept. You can restore it later.','为全家删除此菜谱？保留历史菜单和照片，可稍后恢复。')))return
 if(await syncKitchen(restore?'restore':'trash',{recipe:i,rev:shared.rev}))$('dialog').close()
}
function leaveKitchen(){
 if(!shared)return
 shared=null
 location.reload()
}
function enterKitchen(client,home,user){
 if(shared?.id===home.id){page=0;render();syncKitchen();return}
 if(shared)shared.token=null
 shared={id:home.id,name:home.name,user,client,last:'',rev:0,members:[]}
 $('dialog').close()
 applyPhotos([])
 resetLists()
 state.meals={}
 state.slot=defaultSlot()
 state.user=-1
 stock.length=recipes.length=people.length=0
 meal=fresh()
 page=0
 render()
 syncKitchen()
}
const decisions=['pending','approved','declined','alternative']
function applyKitchen(data){
 const idx=id=>data.people.findIndex(x=>x.id===id)
 const lastMeals=state.meals
 if(shared.menuSort!==data.menuSort)shared.ranking=null
 shared.menuOrder=data.menuOrder||[]
 shared.menuSort=data.menuSort
 shared.schedule=data.schedule
 shared.members=data.people
 shared.rev=data.rev
 shared.seeded=!!data.book?.seeded
 state.user=idx(shared.user)
 people.splice(0,people.length,...data.people.map(m=>esc(m.name)))
 stock.splice(0,stock.length,...(data.book?.stock||[]).map(s=>({...s,q:Number(s.q)})))
 recipes.splice(0,recipes.length,...(data.book?.recipes||[]).map(r=>({...r,time:Number(r.time),need:Object.fromEntries(Object.entries(r.need).map(([k,q])=>[k,Number(q)])),cover:null})))
 state.meals={}
 for(const m of data.meals){
  const timestamp=new Date(m.until)
  const until=new Date(+timestamp-timestamp.getTimezoneOffset()*60000).toISOString().slice(0,16)
  const old=lastMeals[m.slot]
  const next={...fresh(),pins:m.pins||[],daily:m.daily,instant:+timestamp,chef:idx(m.chef),chefs:m.chefs?.map(idx),until,title:m.title||'',published:m.published,theme:m.published?m.theme:old?.theme||0}
  for(const r of m.requests){
   const row={id:r.id,votes:r.votes.map(idx),status:decisions.indexOf(r.decision),alt:r.alternative===null?undefined:Number(r.alternative),reason:r.note}
   if(r.recipe_index===null)next.ideas.push({...row,en:r.dish,cn:r.dish,by:idx(r.author_id),out:r.takeout})
   else next.rows[r.recipe_index]=row
  }
  state.meals[m.slot]=next
 }
 applyPhotos(data.photos||[])
 for(const {slot,recipe} of data.carts||[]){
  const m=state.meals[slot]??=fresh()
  m.carts??={}
  const ids=m.carts[state.user]??=[]
  ids.push(recipe)
 }
 meal=state.meals[state.slot]??=fresh()
 recipes.forEach((r,i)=>Object.assign(r,{votes:[],status:0,alt:undefined,reason:'',id:null},meal.rows[i]))
 render()
}
async function syncKitchen(op='read',args={},force=false){
 const s=shared
 if(!s)return false
 if(!s.last&&op!=='read')return false
 if(s.writing){if(op!=='read')alert(t('Saving, please retry.','保存中，请稍后再试。'));return false}
 if(force||op==='sort')s.ranking=null
 const write=op!=='read'
 if(write){s.writing=true;document.querySelector('main').inert=true}
 const token=s.token=Symbol()
 try{
 const {data,error}=await s.client.rpc('kitchen_sync',{h:s.id,op,args:{...args,slot:state.slot}})
 if(shared!==s||s.token!==token)return false
 if(error)throw error
 const json=JSON.stringify(data)
 force ||= s.error
 s.error=false
 if(force||write||s.last!==json){
 if(!force&&!write&&s.last&&($('dialog').open||page===4||document.activeElement?.closest('main form')))return false
 s.last=json;applyKitchen(data)
 }
 return true
 }catch(e){
 if(shared===s){
 s.error=true
 if(write&&s.last)applyKitchen(JSON.parse(s.last))
 if(write)alert(e.message)
 const msg=$('#syncStatus')
 if(msg)msg.textContent=t('Sync failed · Retry','同步失败 · 重试')
 }
 return false
 }finally{if(write){s.writing=false;document.querySelector('main').inert=false}}
}
function bookData(stock,recipes,seeded){
 return {seeded,stock,recipes:recipes.map(({en,cn,time,note,cnote,need,active,labels,videos,deleted})=>({en,cn,time,note,cnote,need,active,labels,videos,deleted}))}
}
function saveBook(){
 return syncKitchen('book',{content:bookData(stock,recipes,shared.seeded),rev:shared.rev})
}
function toggleActive(i){
 recipes[i].active=!recipes[i].active
 if(shared)return saveBook()
 render()
}
function kitchenBanner(){
 const notice=shared.last&&!shared.rev?`<p>${t('This shared kitchen is empty. The owner can copy recipes from the original browser.','共享厨房尚为空，管理员可以从原浏览器导入菜谱。')}</p>`:''
 const start=shared.last&&isOwner()&&!shared.rev?`<button class="primary" onclick="previewLocal()">${t('Import from this browser','从本机导入')}</button>`:''
 return `<div class="line row">${notice}${start}<b>${esc(shared.name)} · ${people[state.user]||'…'}</b><button id="syncStatus" onclick="syncKitchen('read',{},true)">${shared.error?t('Sync failed · Retry','同步失败 · 重试'):t('Refresh','刷新')}</button></div>`
}
if(typeof window!=='undefined'){
 window.addEventListener('focus',()=>{if(shared&&page!==4&&!$('#exportPanel'))syncKitchen()})
 window.enterKitchen=enterKitchen
 window.leaveKitchen=leaveKitchen
 setInterval(()=>{if(shared&&page!==4&&!document.hidden&&!$('dialog').open&&!$('#exportPanel')&&!document.activeElement?.closest('main form'))syncKitchen()},12000)
}

function menuRecords(source){
 return Object.entries(source.meals||{}).filter(([slot])=>/^\d{4}-\d{2}-\d{2}\|(lunch|dinner)$/.test(slot)).map(([slot,m])=>{
  const dishes=m.published||[...(m.rows||[]).map((row,i)=>row?.status===1?source.recipes[i]:null),
   ...(m.ideas||[]).filter(r=>r.status===1)].filter(Boolean)
  return {slot,title:m.title||'',theme:m.theme||0,dishes:dishes.map(r=>({en:r.en,cn:r.cn||r.en}))}
 }).filter(m=>m.dishes.length).sort((a,b)=>b.slot.localeCompare(a.slot))
}
function menuLabel(m){
 const [day,kind]=m.slot.split('|')
 return `${day} · ${mealName(kind)} ${esc(m.title)} (${m.dishes.length})`
}
function historyPanel(){
 const list=menuRecords(state).filter(m=>m.slot.split('|')[0]<=date())
 return `<section class="line history"><div class="row"><h2>${t('Meal history','历史菜单')}</h2>
</div>
 ${list.map(m=>`<button class="past" onclick="switchMeal(...'${m.slot}'.split('|'))"><b>${menuLabel(m)}</b><small>${m.dishes.map(name).join(' · ')}</small></button>`).join('')||`<small>${t('No approved meals here yet.','暂无已确认的菜单。')}</small>`}</section>`
}
function oldAlbum(){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('mycuisine-albums')
  req.onupgradeneeded=()=>{req.transaction.abort();resolve([])}
  req.onerror=()=>reject(req.error)
  req.onsuccess=()=>{
   const db=req.result
   if(!db.objectStoreNames.contains('pictures')){db.close();resolve([]);return}
   const read=db.transaction('pictures').objectStore('pictures').getAll()
   read.onsuccess=()=>resolve(read.result)
   read.onerror=()=>reject(read.error)
   db.close()
  }
 })
}
async function previewLocal(){
 if(!shared||!isOwner())return
 const original=shared
 let album=[]
 try{album=await oldAlbum()}catch{alert(t('Could not read older photos.','无法读取旧照片。'))}
 if(shared!==original)return
 const source=JSON.parse(localStorage.getItem(key)||'null')
 const d=$('dialog'),s=shared
 const menus=source?menuRecords(source):[]
 const owner=isOwner()
 const canCopy=owner&&source&&!s.rev
 d.innerHTML=`<form><div class="row"><h2>${t('Saved in this browser','本浏览器中的数据')}</h2><button type="button" onclick="this.closest('dialog').close()">×</button></div>
 <p>${t('Choose what to share. Original copies stay on this device.','请选择要共享的数据。本机原始数据将保留。')}</p>
 ${source?`<details><summary>${source.recipes.length} ${t('recipes','道菜')} · ${source.stock.length} ${t('pantry items','种食材')}</summary><p>${source.recipes.map(name).join(' · ')}</p><p>${source.stock.map(name).join(' · ')}</p></details>`:''}
 ${canCopy?`<label><input type="checkbox" name="book">${t('Copy recipes and pantry (including samples)','复制菜谱和库存（含示例）')}</label>`:''}
 ${album.map((p,i)=>source?.recipes[p.recipe]&&/^data:image\/jpeg;base64,/.test(p.src)&&/^[a-f0-9-]{36}$/.test(p.id)?`<label><input type="checkbox" name="photo" value="${i}"><img width="80" src="${esc(p.src)}"> ${name(source.recipes[p.recipe])}</label>`:'').join('')}
 ${menus.map((m,i)=>`<label>${owner?`<input type="checkbox" name="menu" value="${i}">`:''}<b>${menuLabel(m)}</b><br>${m.dishes.map(name).join(' · ')}</label>`).join('')||t('No approved menus found on this device.','本机没有已确认菜单。')}
 ${owner&&(menus.length||canCopy||album.length)?`<p>${t('Selected menus will be published to everyone in the household. Existing cloud meals are skipped.','选中的菜单将发布给全家，已有云端餐次将跳过。')}</p><button class="primary">${t('Copy selected to ','复制到 ')}${esc(s.name)}</button>`:owner?'':t('Only the household owner can import.','仅家庭管理员可以导入。')}
 <p role="status"></p></form>`
 d.querySelector('form').onsubmit=async e=>{
  e.preventDefault()
  const form=e.target,values=new FormData(form),message=form.querySelector('[role=status]')
  const selected=values.getAll('menu').map(i=>menus[+i])
  const book=canCopy&&values.has('book')?bookData(source.stock,source.recipes,true):null
  const files=values.getAll('photo').map(i=>album[i])
  if(files.length&&!book&&!s.rev){message.textContent=t('Select recipes first.','请先选择菜谱。');return}
  if(!selected.length&&!book&&!files.length){message.textContent=t('Select something to copy.','请选择要复制的内容。');return}
  form.querySelector('.primary').disabled=true
  const {data,error}=await s.client.rpc('restore_kitchen',{h:s.id,menus:selected,book})
  if(error){message.textContent=error.message;form.querySelector('.primary').disabled=false;return}
  if(shared!==s)return
  let copied=0
  if(await syncKitchen('read',{},true)){
   for(const file of files){
    if(shared!==s)return
    const old=source.recipes[file.recipe]
    const matches=recipes.flatMap((r,i)=>r.en===old.en&&r.cn===old.cn?[i]:[])
    const i=book?file.recipe:matches.length===1?matches[0]:-1
    if(i<0||photos.some(p=>p.recipe===i&&p.id===file.id))continue
    try{
     const blob=await (await fetch(file.src)).blob()
     const path=await storePhoto(s,i,blob,file.id)
     copied++
     if(shared===s&&old.cover===file.id&&!photos.some(p=>p.recipe===i))
      await syncKitchen('cover',{path,position:old.position??50})
    }catch(e){message.textContent=e.message}
   }
  }
  if(shared!==s)return
  d.close()
  page=3;render()
  await syncKitchen('read',{},true)
  alert(t('Menus copied: ','复制菜单 ')+data.added+t(' · Existing meals skipped: ',' · 跳过已有餐次 ')+data.skipped+
   t(' · Photos uploaded: ',' · 已上传照片 ')+copied+'/'+files.length+(files.length>copied?t(' (duplicates, unmatched dishes or failed uploads skipped)','（跳过重复、未匹配或上传失败的照片）'):''))
 }
 d.showModal()
}
