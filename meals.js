function fresh(){return {chef:0,ideas:[],rows:[],until:'',title:''}}
function saveMeal(){
 meal.rows=recipes.map(({votes,status,alt,reason,id})=>({votes,status,alt,reason,id}))
}
function switchMeal(when,kind){
 if(!when)return
 saveMeal()
 state.slot=when+'|'+kind
 meal=state.meals[state.slot]??=fresh()
 recipes.forEach((r,i)=>Object.assign(r,{votes:[],status:0,alt:undefined,reason:"",id:null},meal.rows[i]))
 render()
}
function mealName(kind){return kind==='lunch'?t('Lunch','午餐'):t('Dinner','晚餐')}
function cooks(){return meal.chefs||[meal.chef]}
function chef(){return cooks().includes(state.user)}
function chefNames(){return cooks().map(i=>people[i]).join(' · ')}
function closed(){return !!meal.published||state.slot.split('|')[0]<date()||!!meal.until&&Date.now()>=Date.parse(meal.until)}
function schedule(){
 const [when,kind]=state.slot.split('|')
 const history=Object.entries(state.meals).filter(([k,m])=>k!==state.slot&&(Object.values(m.carts||{}).some(c=>c.length)||m.title||m.ideas.length||m.until||m.chef||m.rows.some(r=>r?.votes?.length||r?.status)))
 return `<section class="line"><div class="row"><div class="tools">
 <input aria-label="Meal date" type="date" value="${when}" onchange="switchMeal(this.value,'${kind}')">
 ${['lunch','dinner'].map(k=>`<button class="${kind===k?'primary':''}" onclick="switchMeal('${when}','${k}')">${mealName(k)}</button>`).join('')}
 ${history.length?`<select aria-label="Plans" onchange="switchMeal(...this.value.split('|'))"><option value="">${t('Other plans','其他计划')}</option>${history.map(([k,m])=>`<option value="${k}">${k.split('|')[0]} · ${mealName(k.split('|')[1])} ${esc(m.title)}</option>`).join('')}</select>`:''}
 </div>${!meal.published&&(chef()||isOwner())?`<button onclick="settings()">${t('Meal settings','用餐设置')}</button>`:''}</div>
 <div class="row" style="margin-top:12px"><b>${esc(meal.title)} ${t('Chef','主厨')} · ${chefNames()}</b><small>${closed()?t('Orders closed','点菜已截止'):meal.until?t('Order by ','截止时间 ')+meal.until.replace('T',' '):t('Orders open · No deadline','点菜中 · 未设截止时间')}</small></div></section>`
}
function settings(){
 if(!chef()&&!isOwner())return
 const d=$('dialog')
 d.innerHTML=`<form><h2>${t('Meal settings','用餐设置')}</h2>
 <label>${t('Occasion (optional)','聚会名称（选填）')}<input name="title" maxlength="60" value="${esc(meal.title)}"></label>
 <fieldset><legend>${t('Chefs · choose one or more','主厨 · 可多选')}</legend>
 ${people.map((p,i)=>`<label><input type="checkbox" name="cook" value="${i}" ${cooks().includes(i)?'checked':''} ${isOwner()?'':'disabled'}> ${p}</label>`).join('')}</fieldset>
 <label>${t('Ordering closes (local time)','点菜截止（本地时间）')}<input type="datetime-local" name="until" max="${state.slot.split('|')[0]}T23:59" value="${meal.until}"></label>
 <p>${t('Clear the date to remove the deadline.','清空日期可取消截止时间。')}</p>
 <button class="primary">${t('Save','保存')}</button> <button type="button" onclick="this.closest('dialog').close()">${t('Cancel','取消')}</button></form>`
 d.querySelector('form').onsubmit=e=>{
 e.preventDefault()
 const f=new FormData(e.target)
 if(shared){
 const chefs=isOwner()?f.getAll('cook').map(i=>shared.members[+i].id):undefined
 if(chefs&&!chefs.length)return alert(t('Select at least one chef.','请至少选择一位主厨。'))
 const until=new Date(f.get('until')||state.slot.split('|')[0]+'T23:59:59').toISOString()
 d.close()
 return syncKitchen('settings',{chefs,until,title:f.get('title').trim()})
 }
 meal.title=f.get('title').trim();meal.until=f.get('until')
 if(!state.user)meal.chef=+f.get('cook')
 d.close();render()
 }
 d.showModal()
}
function voteButton(r,i){
 if(r.status||closed())return orderStatus(r)
 const voted=r.votes.includes(state.user)
 return `<button class="vote ${voted?'chosen':''}" aria-pressed="${voted}" onclick="vote(${i})" ${r.status||closed()?'disabled':''}>${r.status?decision(r):voted?t('✓ Requested','✓ 已点菜'):closed()?t('Closed','已截止'):t('＋ Request','☐ 点菜')}</button>`
}
function ideas(){
 return `<section class="line"><h2>${t('Other ideas & takeout','其他提议与外卖')}</h2><p>${t('Suggest something off the menu. A request won’t place an order.','想吃别的？点菜不会向餐厅下单。')}</p>
 ${closed()?'':`<form class="tools" onsubmit="propose(event)"><select aria-label="Type" name="type"><option value="out">${t('Takeout','外卖')}</option><option value="home">${t('Other idea','其他提议')}</option></select><input required maxlength="75" name="dish" placeholder="${t('Dish or idea','菜品或提议')}"><input maxlength="65" name="place" placeholder="${t('Restaurant (optional)','餐厅（选填）')}"><button class="primary">${t('Suggest & request','提议并点菜')}</button></form>`}
 ${meal.ideas.map((r,j)=>`<div class="row" style="margin-top:14px"><div><b class="dish-title">${name(r)}</b><br><small>${originText(r)} · ${r.votes.length} ${t('requests','人已点')}</small></div>${voteButton(r,recipes.length+j)}</div>`).join('')}</section>`
}
function originText(r){return (r.out?t('Takeout','外卖'):t('Other idea','其他提议'))+' · '+people[r.by]}
function propose(e){
 e.preventDefault()
 if(closed())return render()
 const f=new FormData(e.target),dish=f.get('dish').trim(),place=f.get('place').trim()
 if(!dish)return
 const label=dish+(place?' · '+place:'')
 if(shared)return syncKitchen("idea",{dish:label,out:f.get("type")==="out"})
 meal.ideas.push({en:label,cn:label,by:state.user,out:f.get('type')==='out',status:0,votes:[state.user]})
 render()
}
function items(){return recipes.concat(meal.ideas)}
function vote(i){
 const r=items()[i],u=state.user
 if(shared)return r.id?syncKitchen('toggle',{id:r.id,add:!r.votes.includes(u)}):syncKitchen('order',{ids:[i]})
 if(!closed()&&!r.status&&(!r.need||r.active))r.votes=r.votes.includes(u)?r.votes.filter(x=>x!==u):[...r.votes,u]
 render()
}
function decide(i,status,alt,reason=''){
 const r=items()[i]
 if(!chef()||r.status&&status||status===1&&r.need&&!r.active)return
 if(shared)return syncKitchen('decision',{id:r.id,decision:decisions[status],alt,reason})
 Object.assign(r,{status,alt,reason});render()
}
function review(){
 const all=items()
 if(meal.published)return approvedMenu(all)
 let h=approvedMenu(all)+`<h2>${chef()?t('Requests & decisions','点菜与处理'):t('My other requests','我的其他点菜')}</h2>`
 let count=0
 all.forEach((r,i)=>{
 if(r.status===1)return
 if(chef()?!r.votes.length&&!r.status:!r.votes.includes(state.user))return
 count++
 const shortage=r.need?gapText(shortages(r)):''
 let actions=''
 if(chef()){
 actions=r.status?`<button onclick="decide(${i},0)">${t('Reopen','重新处理')}</button>`:`<button class="yes" ${r.need&&!r.active?'disabled':''} onclick="decide(${i},1)">${shortage?t('Approve & restock','接单并补货'):t('Approve','接单')}</button><button onclick="decline(${i})">${t('Decline','拒绝')}</button>
 <select aria-label="Alternative" onchange="if(this.value==='other'){this.selectedIndex=0;decline(${i},true)}else decide(${i},3,+this.value)" ><option disabled selected>${t('Suggest…','推荐换菜')}</option>${recipes.map((b,j)=>b!==r&&b.active&&!b.status?`<option value="${j}">${name(b)}</option>`:'').join('')}<option value="other">${t('Other · explain decline','其他 · 填写拒绝原因')}</option></select>`
 }else if(!closed()&&r.status===3&&recipes[r.alt].active&&!recipes[r.alt].votes.includes(state.user)&&!recipes[r.alt].status)actions=`<button onclick="vote(${r.alt})">${t('Request alternative','改点推荐菜')}</button>`
 h+=`<div class="line row"><div><b>${name(r)}</b> · ${decision(r)}${r.reason?`<p style="white-space:pre-wrap">${t('Chef’s note','主厨说明')} · ${esc(r.reason)}</p>`:''}<br><small>${r.votes.map(x=>people[x]).join(', ')} · ${!r.need?originText(r):!r.active?t('Inactive','已停用'):shortage?`<strong style="font:600 15px system-ui" class="short">${t('Short on ','库存不足 ')}${shortage}</strong>`:t('Home cooking','家常菜')}</small></div><div class="tools">${actions}</div></div>`
 })
 return h+(count?'':t('No other requests.','暂无其他点菜。'))
}

function decline(i,required=false){
 if(!chef()||items()[i].status)return
 const d=$('dialog')
 d.innerHTML=`<form><h2>${t('Decline','拒绝')} · ${name(items()[i])}</h2>
 <label>${required?t('Reason','原因'):t('Reason (optional)','原因（选填）')}<textarea maxlength="300" ${required?'required':''}></textarea></label>
 <p>${t('Requesters can read your note in Meal plan.','点菜者可在用餐计划中看到说明。')}</p>
 <button class="primary">${t('Confirm decline','确认拒绝')}</button> <button type="button" onclick="this.closest('dialog').close()">${t('Cancel','取消')}</button></form>`
 d.querySelector('form').onsubmit=e=>{
 e.preventDefault()
 const note=d.querySelector('textarea').value.trim()
 if(required&&!note)return
 d.close();decide(i,2,undefined,note)
 }
 d.showModal()
}
