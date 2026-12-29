const $=s=>document.querySelector(s), key='mycuisine1', people=[],day=86400000
const date=(ago=0)=>new Date(Date.now()-new Date().getTimezoneOffset()*60000-ago*day).toISOString().slice(0,10)
const state={zh:false,user:-1,stock:[],recipes:[]}
let page=4
const {stock,recipes}=state, t=(a,b)=>state.zh?b:a, esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;'),name=r=>esc(t(r.en,r.cn)),unit=s=>esc(t(s.u,({pcs:'个',bunch:'把'})[s.u]||s.u))
function missing(r,combined=false){
 return Object.keys(r.need).filter(k=>stock[k].q<r.need[k]+(combined?recipes.reduce((n,b)=>n+(b!==r&&b.status===1?(b.need[k]||0):0),0):0)).map(k=>name(stock[k])).join(', ')
}
const ready=r=>r.active&&!missing(r)
function decision(r){
 return [t('Pending','待处理'),t('Approved','已接单'),t('Declined','暂不安排'),t('Try instead · ','建议换成 ')+(recipes[r.alt]?name(recipes[r.alt]):'')][r.status]
}
state.meals??={}
state.slot??=defaultSlot()
let meal=state.meals[state.slot]??=fresh()
let deadlineTimer
function render(){
 saveMeal()
 if(typeof window!=='undefined'){
 clearTimeout(deadlineTimer)
 const midnight=new Date();midnight.setHours(24,0,0,0)
 deadlineTimer=setTimeout(render,Math.min(midnight.getTime(),!closed()?deadline():Infinity)-Date.now()+100)
 }
 if(!shared)page=4
 rememberList()
 document.documentElement.lang=t('en','zh')
 const tabs=[t('Menu','点菜'),t('Recipes','菜谱'),t('Pantry','库存'),t('Meal plan','用餐计划')],user=state.user
 $('header').innerHTML=`<div><strong><svg width="35" height="36" viewBox="0 0 40 40" fill="none" stroke="#b84c2d" stroke-width="2.7" stroke-linecap="round"><path d="M3 19h34Q34 33 20 33T3 19M14 36h12M12 13c5-5-4-5 1-10M21 13c5-5-4-5 1-10M30 13c5-5-4-5 1-10"/></svg>MyCuisine</strong><nav>${(shared?tabs:[]).map((v,i)=>`<button class="${page===i?'on':''}" onclick="page=${i};render()">${v}</button>`).join('')}</nav><div class="tools"><button class="identity" aria-current="${page===4?'page':'false'}" onclick="page=4;render()">${esc(globalThis.accountLabel||t('Sign in','登录'))}</button><button class="plain" onclick="state.zh=!state.zh;render()">${t('中文','EN')}</button></div></div>`
 let h=`<div class="eyebrow">${t('Family kitchen','我家小厨')} &nbsp; / &nbsp; ${new Date((page===0||page===3?state.slot.split('|')[0]:date())+'T12:00').toLocaleDateString(t('en-US','zh-CN'),{weekday:'long',month:'short',day:'numeric'})}</div><div class="row"><h1>${[state.slot.endsWith('lunch')?t('What’s for lunch?','午餐吃什么？'):t('What’s for dinner?','晚餐吃什么？'),t('Recipe book','家庭菜谱'),t('Kitchen pantry','厨房库存'),t('Meal plan','用餐计划'),t('Profile','我的')][page]}</h1>${(!shared||isOwner())&&(page===1||page===2)?`<button class="primary" onclick="edit()">＋ ${page===1?t('Add recipe','添加菜谱'):t('Add ingredient','添加食材')}</button>`:''}</div>`
 if(shared&&page!==4)h+=kitchenBanner()
 if(shared&&!shared.last&&page!==4){$('main').innerHTML=h;return}
 if(page===0||page===3)h+=schedule()
 if(!page&&chef()&&!meal.published){
 const warnings=recipes.filter(r=>r.active&&!r.status&&r.votes.length&&shortages(r).length)
 if(warnings.length)h+=`<div class="row line shop"><b>${t('Requests needing groceries','需要补货的点菜')} · ${warnings.length}</b><button onclick="page=3;render()">${t('Review requests','查看点菜')}</button></div>`
 }
 if(page===4){
 h+=`<div id="profileBody"><section class="line" id="cloud"></section></div>`
 }else if(page<2){
 h+=`<p>${page?t('Open a dish to edit its recipe.','点击菜品编辑菜谱。'):t('Tap + to add dishes to your cart. The chef can restock missing ingredients.','点击 + 加入餐篮，缺少的食材可由主厨补货。')}</p>${filters()}${!page&&shared?menuControls():''}${searchBar()}<div class="grid">`
 const indexes=page?[...recipes.keys()]:menuIndexes()
 indexes.forEach(i=>{
 const r=recipes[i]
 if(r.deleted||!matches(r,i)||(!page&&!r.active))return
 h+=`<article data-item="${i}"><button aria-label="${name(r)}" class="photo" style="${i<6&&(!shared||shared.seeded)?'background-position:'+i%3*50+'% '+(i<3?13:87)+'%':'background:#e4ebdc'}" onclick="edit(${i})">${picture(i)}<span>◷ &nbsp;${r.time} ${t('min','分钟')}</span>${!cover(i)&&(i>=6||shared&&!shared.seeded)?esc(t(r.en,r.cn).slice(0,1)):''}</button><div class="pad">${!page&&meal.pins?.includes(i)?`<small class="chefPick">★ ${t('Chef’s pick','主厨推荐')}</small>`:''}${page?`<button class="album" onclick="album(${i})">${t('Photos','相册')} · ${photos.filter(p=>p.recipe===i).length}</button>`:''}<h2 class="dish-title"><button type="button" onclick="edit(${i})">${name(r)}</button></h2>${r.cn!==r.en?`<small class="dish-subtitle">${esc(t(r.cn,r.en))}</small>`:""}<div class="row">${page?`<small>${missing(r)?t('Missing ','缺少 ')+missing(r):t('In stock','食材齐全')}</small><button ${shared&&!isOwner()?"disabled":""} onclick="toggleActive(${i})" class="${r.active?'yes':''}">${r.active?t('Active','已启用'):t('Inactive','已停用')}</button>`:`<small>${r.votes.length} ${t('requested','人已点')}</small>${orderButton(r,i)}`}</div></div></article>`
 })
 h+='</div>'+(filter&&!recipes.some((r,i)=>!r.deleted&&matches(r,i)&&(page||r.active))?t('No matching dishes. Select All to clear the filter.','没有符合条件的菜品，请选择全部。'):!page&&!recipes.some(r=>r.active)?t('Activate a recipe to start.','请启用菜谱。'):'')
 if(page===1&&isOwner()&&recipes.some(r=>r.deleted))h+=`<details class="line"><summary>${t('Deleted recipes','已删除菜谱')}</summary>${recipes.map((r,i)=>r.deleted?`<div class="row"><b>${name(r)}</b><button onclick="trashRecipe(${i},true)">${t('Restore as inactive','恢复为停用')}</button></div>`:'').join('')}</details>`
 if(!page&&!meal.published)h+=ideas()+(closed()?'':`<button class="primary cartbar" onclick="showCart()">${people[user]} · ${t('View cart','查看餐篮')} (${cart().length})</button>`)
 }else if(page===2){
 h+=searchBar()
 stock.forEach((s,i)=>{let d=(Date.parse(date())-Date.parse(s.date))/day
 h+=`<div data-item="${i}" class="line row"><div><b>${name(s)}</b><br><small>${d} ${t('days in storage','天前入库')}</small></div><div class="tools">${shared&&!isOwner()?`${s.q} ${unit(s)}`:`<button onclick="change(${i},-1)">−</button>${s.q} ${unit(s)}<button onclick="change(${i},1)">＋</button><button onclick="edit(${i})">${t('Edit','编辑')}</button>`}</div></div>`})
 }else{
 h+=historyPanel()+review()
 }
 $('main').innerHTML=h
 if(lists[page]){
  searchList(lists[page].query)
  globalThis.scrollTo?.(0,lists[page].scroll)
 }
 if(shared)showPhotos()
 if(page===4)globalThis.mountProfile?.($('#cloud'))
}
function change(i,n){stock[i].q=Math.max(0,stock[i].q+n);if(shared)return saveBook();render()}
function edit(i,prefill=''){
 if(i===undefined&&shared&&!isOwner())return
 const chinese=/[\p{Script=Han}]/u.test(prefill)
 const food=page!==2,list=food?recipes:stock,r=list[i]||{},d=$('dialog')
 const field=(label,k,v='',attrs='required')=>`<label>${label}<input name="${k}" value="${esc(v)}" ${attrs}></label>`
 const number='type="number" step="any" min="0"'
 d.innerHTML=`<form><div class="row"><h2>${r.en?name(r):food?t('New recipe','新菜谱'):t('New ingredient','新食材')}</h2><button type="button" onclick="this.closest('dialog').close()">✕</button></div>`+((!page&&i!==undefined)||shared&&!isOwner()?`<p>${Object.entries(r.need).map(([k,q])=>name(stock[k])+' × '+q+' '+unit(stock[k])).join(' · ')}</p><div style="white-space:pre-wrap">${esc(t(r.note,r.cnote))}</div><p>${links(r)}</p>`:
 field(t('English name','英文名'),'en',r.en??(chinese?'':prefill),chinese?'':'required')+field(t('Chinese name','中文名'),'cn',r.cn??(chinese?prefill:''),chinese?'required':'')+(food?
 fields(r,i)+field(t('Minutes','分钟'),'time',r.time||20,'type="number" min="1" required')+['note','cnote'].map((k,n)=>`<label>${n?'做法':'Instructions'}<textarea name="${k}">${esc(r[k]||'')}</textarea></label>`).join('')+recipeDetails(r):
 field(t('Quantity','数量'),'q',r.q??1,number+' required')+field(t('Unit','单位'),'u',r.u||'pcs',r.u?'readonly':'required')+field(t('Stored on','入库日期'),'date',r.date||date(),'required type="date" max="'+date()+'"'))+`<button class="primary">${t('Save','保存')}</button> ${food&&r.en&&isOwner()?`<button class="danger" type="button" onclick="trashRecipe(${i})">${t('Delete recipe','删除菜谱')}</button>`:''}`)+'</form>'
 d.querySelector('form').onsubmit=e=>{
 e.preventDefault()
 let f=Object.fromEntries(new FormData(e.target)),v={en:f.en.trim()||f.cn.trim(),cn:f.cn.trim()||f.en.trim()}
 if(!v.en)return alert(t('Enter a name.','请输入名称。'))
 if(food){
 const videos=[...new Set(f.videos.split(/\r?\n/).map(x=>x.trim()).filter(Boolean))]
 if(videos.some(x=>!videoSite(x)))return alert(t('Use one HTTPS YouTube or TikTok link per line.','每行请输入一个 YouTube 或 TikTok 的 HTTPS 链接。'))
 let ingredients
 try{ingredients=readIngredients(e.target)}catch(error){return alert(error.message)}
 const {need,added}=ingredients
 stock.push(...added)
 v.videos=videos
 Object.assign(v,{labels:collect(new FormData(e.target)),need,note:f.note||f.cnote,cnote:f.cnote||f.note,time:+f.time})
 }else Object.assign(v,{q:+f.q,u:f.u,date:f.date})

 if(i===undefined)list.push(food?{...v,active:true,status:0,votes:[]}:v)
 else Object.assign(r,v)
 d.close();if(shared)return saveBook();render()
 }
 d.showModal();d.scrollTop=0
}
switchMeal(...defaultSlot().split('|'))
if(typeof window!=='undefined')window.addEventListener('pageshow',e=>{if(e.persisted)switchMeal(...defaultSlot().split('|'))})
