const groups=[
 ['Cuisine','菜系','Chinese 中餐','American 美式','French 法式','Italian 意式','Japanese 日料','Korean 韩餐','Fusion 融合菜'],
 ['Dish type','菜品类别','Meat 荤菜','Eggs 蛋类','Vegetables 素菜','Soup 汤羹','Bread 面包','Dessert 甜品','Seafood 海鲜','Main 主食'],
 ['Method','烹饪方式','Braise 红烧','Stir-fry 炒','Simmer 煮','Bake 烘焙','Steam 蒸','Fry 炸','Grill 烤'],
 ['Meal','用餐场景','Breakfast 早餐','Lunch 午餐','Dinner 晚餐','Snack 点心'],
 ['Tags','标签','Fast-food 快餐','Bakery 烘焙类','Quick 快手菜','Favorite 最爱']
]
const presets=[[2,2,2,4],[2,3,3,4,4],[2,4,3,4,4],[2,2,2,4],[2,5,4,4,4],[4,6,5,2,3]]
const labels=(r,i)=>r.labels??((shared&&!shared.seeded?[]:presets[i])||[]).map((n,k)=>groups[k][n])
const local=x=>groups.some(g=>g.slice(2).includes(x))?t(...x.split(' ')).replace('Fast-food','Fast food'):x
let filter=''
function options(i){
 return [...new Set([...groups[i].slice(2),...recipes.flatMap((r,j)=>r.deleted?[]:labels(r,j)[i]||[]).flatMap(x=>x.split(/[,，]/).map(v=>v.trim())).filter(Boolean)])]
}
function matches(r,i){
 return !filter||labels(r,i).some(x=>x.split(/[,，]/).some(v=>v.trim()===filter))
}
function filters(){
 const items=[...new Set(groups.flatMap((_,i)=>options(i)))]
 if(!items.includes(filter))filter=''
 const quick=['',groups[0][2],groups[0][3],groups[4][2],groups[4][3],groups[1][7]]
 if(!quick.includes(filter))quick.push(filter)
 return '<div class="tools">'+quick.map(x=>`<button class="${filter===x?'primary':''}" value="${esc(x)}" onclick="filter=this.value;render()">${x?esc(local(x)):t('All','全部')}</button>`).join('')+
 `<select aria-label="Filter" onchange="filter=this.value;render()"><option value="">${t('All filters','全部筛选')}</option>${groups.map((g,k)=>`<optgroup label="${t(...g)}">${options(k).map(x=>`<option value="${esc(x)}" ${x===filter?'selected':''}>${esc(local(x))}</option>`).join('')}</optgroup>`).join('')}</select></div>`
}
function fields(r,i){
 return '<details><summary>'+t('Classification & tags','分类与标签')+'</summary>'+groups.map((g,k)=>{
 const values=(labels(r,i)[k]||'').split(/[,，]/).map(x=>x.trim())
 return `<fieldset><legend>${t(...g)}</legend>${options(k).map(x=>`<label><input type="checkbox" name="g${k}" value="${esc(x)}" ${values.includes(x)?'checked':''}>${esc(local(x))}</label>`).join('')}<input name="custom${k}" placeholder="${t('Add custom values, comma separated','自定义，用逗号分隔')}"></fieldset>`
 }).join('')+'</details>'
}
function collect(form){
 return groups.map((_,k)=>[...new Set([...form.getAll('g'+k),...form.get('custom'+k).split(/[,，]/).map(x=>x.trim()).filter(Boolean)])].join(','))
}
let photos=[]
const bucket=s=>s.client.storage.from('kitchen-photos')
function applyPhotos(rows){
 const previous=new Map(photos.map(p=>[p.path,p]))
 photos=rows.map(row=>{
  const [,index,file]=row.path.split('/')
  const p=previous.get(row.path)||{path:row.path,id:file.slice(0,-4),recipe:+index}
  previous.delete(row.path)
  p.by=people[shared.members.findIndex(m=>m.id===row.by)]||''
  p.date=row.created.slice(0,10)
  const r=recipes[p.recipe]
  if(r&&(!r.cover||row.position!=null))Object.assign(r,{cover:p.id,position:row.position??50})
  return p
 })
 for(const p of previous.values())if(p.url)URL.revokeObjectURL(p.url)
}
function cover(i){return photos.find(p=>p.recipe===i&&p.id===recipes[i].cover)}
function picture(i){
 const p=cover(i)
 return p?`<img class="cover" data-photo="${esc(p.path)}" style="object-position:50% ${recipes[i].position??50}%" alt="">`:''
}
const nearby=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>{
 for(const entry of entries)if(entry.isIntersecting){
  nearby.unobserve(entry.target)
  loadPicture(entry.target)
 }
},{rootMargin:'300px'})
function showPhotos(){
 nearby?.disconnect()
 for(const img of document.querySelectorAll?.('img[data-photo]')||[]){
  if(nearby)nearby.observe(img)
  else loadPicture(img)
 }
}
function loadPicture(img){
  if(!img.isConnected)return
  const p=photos.find(p=>p.path===img.dataset.photo)
  if(!p||img.src)return
  if(p.url){img.src=p.url;return}
  p.loading??=bucket(shared).download(p.path).then(({data,error})=>{
   if(error)throw error
   if(photos.includes(p))p.url=URL.createObjectURL(data)
  }).finally(()=>p.loading=null)
  p.loading.then(()=>{if(p.url&&img.isConnected)img.src=p.url}).catch(()=>img.alt=t('Photo unavailable · Refresh','照片加载失败，请刷新'))
}
async function storePhoto(s,i,file,id=crypto.randomUUID()){
 const img=await createImageBitmap(file),c=document.createElement('canvas')
 const ratio=Math.min(1,1200/Math.max(img.width,img.height))
 c.width=Math.max(1,Math.round(img.width*ratio));c.height=Math.max(1,Math.round(img.height*ratio))
 c.getContext('2d').drawImage(img,0,0,c.width,c.height);img.close()
 const encode=q=>new Promise(resolve=>c.toBlob(resolve,'image/jpeg',q))
 let blob=await encode(.82)
 if(blob?.size>1048576)blob=await encode(.55)
 if(!blob||blob.size>1048576)throw Error(t('Try a smaller photo.','请尝试较小的照片。'))
 const path=s.id+'/'+i+'/'+id+'.jpg'
 if(s!==shared)throw Error('Household changed')
 const {error}=await bucket(s).upload(path,blob,{contentType:'image/jpeg'})
 if(error)throw error
 return path
}
async function refreshAlbum(s,i){
 if(shared!==s)return
 $('dialog').close()
 await syncKitchen('read',{},true)
 if(shared===s&&page===1)album(i)
}
async function upload(input,i){
 const files=[...input.files],s=shared
 if(!files.length)return
 $('dialog').innerHTML='<p>'+t('Uploading…','正在上传…')+'</p>'
 for(const file of files){
 try{await storePhoto(s,i,file)}catch(e){alert(e.message)}
 }
 await refreshAlbum(s,i)
}
async function removePhoto(i,id){
 if(!isOwner()||!confirm(t('Delete for everyone?','为全家删除照片？')))return
 const s=shared,p=photos.find(p=>p.recipe===i&&p.id===id)
 const {error}=await bucket(s).remove([p.path])
 if(error)alert(error.message)
 await refreshAlbum(s,i)
}
async function choose(i,id,position=50){
 if(!isOwner())return
 const p=photos.find(p=>p.recipe===i&&p.id===id)
 if(await syncKitchen('cover',{path:p.path,position}))album(i)
}
function album(i){
 const d=$('dialog'),r=recipes[i],list=photos.filter(p=>p.recipe===i)
 d.innerHTML=`<div class="row"><h2>${name(r)}</h2><button onclick="this.closest('dialog').close()">✕</button></div>
 <p>${t('Shared with your household. The owner chooses the cover.','全家共享照片，管理员可选择封面。')}</p>
 <label class="primary add">${t('＋ Add photos','＋ 添加照片')}<input type="file" multiple accept="image/*" onchange="upload(this,${i})"></label>
 ${list.map(p=>`<div class="shot"><img data-photo="${esc(p.path)}" style="object-position:50% ${p===cover(i)?r.position??50:50}%" alt="${name(r)}"><small>${p.date} · ${p.by}</small><div class="row">${p===cover(i)?'<b>★ '+t('Menu cover','菜单封面')+'</b>':!isOwner()?'':`<button class="yes" onclick="choose(${i},'${p.id}')">${t('Set as cover','设为封面')}</button>`}${!isOwner()?'':`<button onclick="removePhoto(${i},'${p.id}')">${t('Delete','删除')}</button>`}</div>${isOwner()&&p===cover(i)?`<label>${t('Vertical crop','调整上下位置')}<input type="range" value="${r.position??50}" oninput="this.closest('.shot').querySelector('img').style.objectPosition='50% '+this.value+'%'" onchange="choose(${i},'${p.id}',+this.value)"></label>`:''}</div>`).join('')}`
 showPhotos();if(!d.open)d.showModal()
}
function ingredientRow(k='',amount=''){
 return `<div class="ingredient">
 <select aria-label="${t('Ingredient','食材')}" required onchange="updateUnit(this)">
 <option value="">${t('Choose ingredient','选择食材')}</option>
 ${stock.map((s,j)=>`<option value="${j}" ${String(j)===k?'selected':''}>${name(s)} (${unit(s)})</option>`).join('')}
 <option value="new">${t('＋ New ingredient','＋ 新食材')}</option></select>
 <input aria-label="${t('Amount','用量')}" type="number" required step="any" min="0" placeholder="${t('Qty','数量')}" value="${amount}">
 <button type="button" aria-label="${t('Remove ingredient','删除食材')}" onclick="this.parentElement.remove()">×</button>
 <div hidden></div></div>`
}
function updateUnit(select){
 const box=select.parentElement.lastElementChild
 box.hidden=select.value!=='new'
 box.innerHTML=box.hidden?'':`<input required placeholder="${t('Ingredient name','食材名称')}"><input required placeholder="${t('Unit, e.g. g','单位，如 克')}"><small>${t('Added to Pantry with zero stock when saved.','保存后将加入库存，初始数量为零。')}</small>`
}
function readIngredients(form){
 const need={},added=[]
 for(const row of form.querySelectorAll('.ingredient')){
 let k=row.querySelector('select').value
 const [qty,label,u]=row.querySelectorAll('input')
 if(k==='new'){
 const en=label.value.trim(),unitName=u.value.trim()
 if(!en||!unitName)throw Error(t('Enter a name and unit.','请输入名称和单位。'))
 if([...stock,...added].some(s=>[s.en,s.cn].some(n=>n.toLowerCase()===en.toLowerCase())))throw Error(t('Choose the existing ingredient instead.','请选择已有的食材。'))
 k=stock.length+added.length
 added.push({en,cn:en,u:unitName,q:0,date:date()})
 }
 if(k===''||!(+qty.value>0))throw Error(t('Choose an ingredient and enter a positive amount.','请选择食材并输入大于零的数量。'))
 if(k in need)throw Error(t('Combine duplicate ingredients into one row.','请合并重复食材。'))
 need[k]=+qty.value
 }
 if(!Object.keys(need).length)throw Error(t('Add at least one ingredient.','请添加至少一种食材。'))
 return {need,added}
}
function videoSite(url){
 try{
 const u=new URL(url)
 if(u.protocol!=='https:'||u.username||u.password)return ''
 for(const host of ['youtube.com','youtu.be','tiktok.com']){
 if(u.hostname===host||u.hostname.endsWith('.'+host))return host==='tiktok.com'?'TikTok':'YouTube'
 }
 }catch{}
 return ''
}
function links(r){
 return (r.videos||[]).filter(videoSite).map((url,j)=>`<a target="_blank" rel="noopener noreferrer" href="${esc(url)}">${videoSite(url)} · ${t('Video','视频')} ${j+1} ↗</a>`).join(' &nbsp; ')
}
function recipeDetails(r){
 return `<div class="row"><b>${t('Ingredients','食材')}</b><button class="yes" type="button" onclick="this.parentElement.nextElementSibling.insertAdjacentHTML('beforeend',ingredientRow())">${t('＋ Add ingredient','＋ 添加食材')}</button></div>
 <div>${Object.entries(r.need||{}).map(([k,q])=>ingredientRow(k,q)).join('')}</div>
 <label>${t('Recipe videos (optional)','烹饪视频（选填）')}<small style="display:block">${t('YouTube or TikTok · one link per line','YouTube 或 TikTok · 每行一个链接')}</small>
 <textarea name="videos" placeholder="https://…">${esc((r.videos||[]).join('\n'))}</textarea></label><p>${links(r)}</p>`
}

// Keep browsing state separate from the shared household data.
const lists=Array.from({length:3},()=>({query:'',filter:'',scroll:0}))
let previousPage=-1
function resetLists(){
 for(const list of lists)Object.assign(list,{query:'',filter:'',scroll:0})
 previousPage=-1
 filter=''
}
function rememberList(){
 const prev=lists[previousPage]
 if(prev){
  prev.scroll=globalThis.scrollY||0
  prev.filter=filter
 }
 if(previousPage!==page)filter=lists[page]?.filter||''
 previousPage=page
}
function normalizeSearch(text){
 return text.normalize('NFKC').toLowerCase().replace(/[-‐‑–]/g,' ').trim()
}
function searchKey(item,index,pantry){
 const fields=[item.en,item.cn]
 if(pantry)fields.push(item.category,item.u,unit(item))
 else{
  fields.push(...labels(item,index))
  for(const k of Object.keys(item.need||{}))fields.push(stock[k]?.en,stock[k]?.cn)
 }
 return normalizeSearch(fields.join(' '))
}
function searchBar(){
 const label=[t('Search menu or ingredients','搜索菜品或食材'),t('Search recipes, ingredients or tags','搜索菜谱、食材或标签'),t('Search pantry','搜索库存食材')][page]
 const add=page===2?t('Add ingredient','添加食材'):t('Add recipe','添加菜谱')
 const action=isOwner()?`<button class="primary" onclick="edit(undefined,lists[page].query.trim())">＋ ${add}</button>`:
  page===0&&!closed()?`<button class="yes" onclick="suggestSearch()">${t('Suggest this dish','提议这道菜')}</button>`:''
 return `<div id="searchAnchor"></div><form class="finder" role="search" onsubmit="event.preventDefault();this.elements.q.blur()">
 <div><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
 <input name="q" type="search" id="query" autocomplete="off" aria-label="${label}" placeholder="${label}" value="${esc(lists[page].query)}" oninput="searchList(this.value,true)">
 <small id="resultCount" role="status"></small>
 <button type="button" id="clearQuery" aria-label="${t('Clear search','清除搜索')}" onclick="clearSearch()">×</button></div></form>
 <section class="line emptySearch" hidden><p>${t('No matches','没有匹配项')}</p>
 ${page<2&&filter?`<button onclick="filter='';render()">${t('Clear filter','清除筛选')}</button>`:''}
 ${action}</section>`
}
function suggestSearch(){
 const input=$('input[name=dish]')
 if(!input)return
 input.value=lists[page].query.trim().slice(0,75)
 $('select[name=type]').value='home'
 input.focus()
}
function clearSearch(){
 const input=$('#query')
 input.value=''
 searchList('',true)
 input.focus({preventScroll:true})
}
function searchList(value,typing=false){
 const list=lists[page]
 list.query=value
 const bar=$('.finder')
 if(!bar)return
 const anchor=$('#searchAnchor')
 const terms=normalizeSearch(value).split(/\s+/).filter(Boolean)
 let count=0
 for(const node of document.querySelectorAll('[data-item]')){
  const index=+node.dataset.item
  const item=(page===2?stock:recipes)[index]
  const key=node._searchKey??=searchKey(item,index,page===2)
  node.hidden=!terms.every(term=>key.includes(term))
  if(!node.hidden)count++
 }
 $('#clearQuery').hidden=!value
 $('#resultCount').textContent=terms.length?count+t(count===1?' match':' matches',' 项'):''
 $('.emptySearch').hidden=!terms.length||count>0
 if(typing&&anchor.getBoundingClientRect().top<0)anchor.scrollIntoView({block:'start'})
}
