function defaultSlot(now=new Date()){
 const local=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-')
 return local+'|'+(now.getHours()<13?'lunch':'dinner')
}
function gaps(dishes){
 const qty=new Map()
 for(const dish of dishes)for(const [id,n] of Object.entries(dish.need||{}))qty.set(id,(qty.get(id)||0)+n)
 return [...qty].map(([id,n])=>[id,Number((n-stock[id].q).toFixed(6))]).filter(([,n])=>n>0)
}
function gapText(rows){
 return rows.map(([id,n])=>name(stock[id])+' × '+n+' '+unit(stock[id])).join(' · ')
}
function shortages(dish){
 const others=recipes.filter(r=>r!==dish&&r.status===1)
 return gaps([...others,dish]).filter(([id])=>dish.need?.[id]).map(([id,n])=>[id,Math.min(n,dish.need[id])])
}
function cart(){
 meal.carts??={}
 return meal.carts[state.user]=(meal.carts[state.user]||[]).filter(i=>{
 const r=recipes[i]
 return r?.active&&!r.status&&!r.votes.includes(state.user)
 })
}
function addDish(i){
 if(closed())return render()
 const ids=cart(),r=recipes[i]
 if(!r?.active||r.status||r.votes.includes(state.user))return
 if(shared)return syncKitchen('cart',{recipe:i,add:!ids.includes(i)})
 if(ids.includes(i))ids.splice(ids.indexOf(i),1)
 else ids.push(i)
 render()
}
function orderStatus(r){
 return `<span class="order-status">${r.status?decision(r):t('Closed','已截止')}</span>`
}
function orderButton(r,i){
 if(r.status||closed())return orderStatus(r)
 if(r.votes.includes(state.user))return `<button class="yes" onclick="vote(${i})">${t('Requested · Undo','已点 · 撤回')}</button>`
 const added=cart().includes(i)
 return `<button class="addDish ${added?'selected':''}" aria-label="${added?t('Remove','移除'):t('Add','添加')} ${name(r)}" aria-pressed="${added}" onclick="addDish(${i})">${added?'✓':'+'}</button>`
}
function showCart(){
 const d=$('dialog'),ids=cart()
 d.innerHTML=`<div class="row"><h2>${t('Your cart','我的餐篮')}</h2><button onclick="this.closest('dialog').close()">×</button></div>
 <p>${people[state.user]} · ${state.slot.split('|')[0]} · ${mealName(state.slot.split('|')[1])}</p>
 ${ids.map(i=>`<div class="row line"><b>${name(recipes[i])}</b><button onclick="Promise.resolve(addDish(${i})).then(showCart)">${t('Remove','移除')}</button></div>`).join('')}
 ${ids.length?`<button class="primary" onclick="submitCart()">${t('Send to chef','提交点菜')} · ${ids.length}</button>`:t('Tap + to add a dish.','点击 + 添加菜品。')}`
 if(!d.open)d.showModal()
}
async function submitCart(){
 $('dialog').close()
 if(closed())return render()
 const ids=cart()
 if(shared){if(!await syncKitchen('order',{ids}))return}
 else for(const i of ids)recipes[i].votes.push(state.user)
 meal.carts[state.user]=[]
 render()
 const d=$('dialog')
 d.innerHTML=`<h2>${t('Order sent!','点菜成功！')}</h2><p>${ids.map(i=>name(recipes[i])).join(' · ')}</p><div class="tools"><button onclick="this.closest('dialog').close()">${t('Keep browsing','继续浏览')}</button><button class="primary" onclick="this.closest('dialog').close();page=3;render();window.scrollTo(0,0)">${t('View meal plan','查看用餐计划')}</button></div>`
 d.showModal()
}
function approvedMenu(all){
 const agreed=meal.published||all.filter(r=>r.status===1)
 const [when,kind]=state.slot.split('|')
 const theme=meal.theme||0
 const title=esc(meal.title)||t('Our table','家宴')
 const shopping=gaps(all.filter(r=>r.status===1))
 const publish=shared&&chef()&&agreed.length?`<button class="primary" onclick="syncKitchen('${meal.published?'unpublish':'publish'}',{theme:${theme}})">${meal.published?t('Unpublish to edit','取消发布并编辑'):t('Publish menu','发布菜单')}</button>`:''
 return `${shared?`<div class="row line"><b>${meal.published?t('Published to household','已发布至家庭'):t('Draft · awaiting chef publication','草稿 · 等待主厨发布')}</b>${publish}</div>`:''}<div class="row planhead"><h2>${t('Approved menu','已确认菜单')} · ${agreed.length}</h2>
 ${agreed.length&&(!shared||meal.published||chef())?`<div class="tools"><select ${meal.published?"hidden":""} aria-label="Menu design" onchange="meal.theme=+this.value;render()">${[t('Garden','花园'),t('Celebration','喜宴'),t('Classic','经典')].map((v,i)=>`<option value="${i}" ${theme===i?'selected':''}>${v}</option>`).join('')}</select><button class="primary" onclick="openMenuExport(this,state.slot,meal.theme||0)">${t('Print / Save PDF','打印 / 存为 PDF')}</button></div>`:''}</div>
 ${!agreed.length?`<p>${t('Dishes will appear here as the chef approves them.','主厨确认后的菜品会显示在这里。')}</p>`:`<section class="paper style${theme}">
 <div class="ornament">${['❦','福','✧'][theme]}</div>
 <small>${when} · ${mealName(kind)}</small><h2>${title}</h2>
 ${agreed.map(r=>`<div class="course"><div class="dish-title">${name(r)}</div>${r.en!==r.cn?`<div class="dish-title translation">${esc(t(r.cn,r.en))}</div>`:''}
 ${chef()&&!meal.published?`<button class="plain" onclick="decide(${all.indexOf(r)},0)">${t('Reopen','重新处理')}</button>`:''}</div>`).join('')}
 <small>MyCuisine · ${t('Chef','主厨')} ${chefNames()}</small></section>`}
 ${chef()&&shopping.length?`<section class="line shop"><h2>${t('Shopping list','补货清单')}</h2><p>${t('Totals for approved dishes','已确认菜品合计缺少')}</p>${shopping.map(pair=>`<div>${gapText([pair])}</div>`).join('')}<details><summary>${t('By dish · before combining','单道菜缺少的食材')}</summary>${agreed.filter(r=>r.need).map(r=>`<p>${name(r)} · ${gapText(gaps([r]))||t('Enough on its own','单独制作足够')}</p>`).join('')}</details></section>`:''}`
}
