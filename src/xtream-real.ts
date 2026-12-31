// POC real: la bóveda se cifra en el navegador; nunca en cookies.
type Kind='tv'|'vod'|'series'
type Login={username:string;password:string;accessKey:string}
type Category={id:string;name:string}
type Item={id:string;categoryId:string;title:string}
const KEY='iptv.poc.v1.vault'
let session:Login|null=null
const encoder=new TextEncoder()
const b64=(buffer:ArrayBuffer|Uint8Array)=>btoa(String.fromCharCode(...new Uint8Array(buffer)))
const bytes=(s:string)=>Uint8Array.from(atob(s),x=>x.charCodeAt(0))
async function derived(password:string,salt:Uint8Array){
 const base=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveKey'])
 return crypto.subtle.deriveKey({name:'PBKDF2',salt:new Uint8Array(salt),iterations:310000,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
export async function encryptLocal(account:Login,passphrase:string){
 if(passphrase.length<12)throw new Error('Frase de desbloqueo de 12 caracteres como mínimo')
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12))
 const key=await derived(passphrase,salt)
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,encoder.encode(JSON.stringify(account)))
 return JSON.stringify({v:1,salt:b64(salt),iv:b64(iv),cipher:b64(cipher)})
}
export async function decryptLocal(saved:string,passphrase:string):Promise<Login>{
 const data=JSON.parse(saved)
 if(data.v!==1)throw new Error('Versión no reconocida')
 const salt=bytes(data.salt),iv=bytes(data.iv)
 if(salt.length!==16||iv.length!==12)throw new Error('Datos corruptos')
 const key=await derived(passphrase,salt)
 const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(iv)},key,bytes(data.cipher))
 const obj=JSON.parse(new TextDecoder().decode(plain))
 if(typeof obj.username!=='string'||typeof obj.password!=='string'||typeof obj.accessKey!=='string')throw new Error('Formato no válido')
 return obj
}
async function api(op:string,kind:Kind,categoryId?:string,id?:string):Promise<any>{
 if(!session)throw new Error('Debes conectarte')
 const response=await fetch('/api/xtream',{
  method:'POST',credentials:'same-origin',redirect:'error',cache:'no-store',headers:{'content-type':'application/json'},
  body:JSON.stringify({op,kind,categoryId,id,...session})
 })
 if(!response.headers.get('content-type')?.includes('application/json'))throw new Error('Sesión de Cloudflare Access no disponible; recarga la página')
 const result=await response.json()
 if(response.status===429)throw new Error('Límite de consultas de la POC alcanzado; espera o termina la prueba')
 if(!response.ok)throw new Error(result.error||'Error de conexión')
 return result.data
}
function element<K extends keyof HTMLElementTagNameMap>(tag:K,value=''):HTMLElementTagNameMap[K]{
 const el=document.createElement(tag);el.textContent=value;return el
}
export function mountXtreamReal(root:HTMLElement){
 const panel=root.querySelector<HTMLElement>('#xtream-real')
 if(!panel)return
 panel.innerHTML=[
 '<h2>Xtream real · POC Cloudflare</h2>',
 '<p>La contraseña se envía por HTTPS al Worker y por HTTP sin cifrar al proveedor. No hay proxy multimedia.</p>',
 '<div class="xtream-form">',
 '<label>Usuario Xtream<input id="real-username" autocomplete="off"></label>',
 '<label>Contraseña Xtream<input id="real-password" type="password" autocomplete="off"></label>',
 '<label>Clave privada de la POC (secreto Worker)<input id="real-access" type="password" autocomplete="off"></label>',
 '<label>Frase de desbloqueo local (12 caracteres mínimo)<input id="real-passphrase" type="password" autocomplete="off"></label>',
 '<div class="form-actions"><button type="button" class="primary" id="real-connect">Conectar</button>',
 '<button type="button" class="secondary" id="real-save">Guardar cifrado</button>',
 '<button type="button" class="secondary" id="real-unlock">Desbloquear</button>',
 '<button type="button" class="secondary" id="real-delete">Borrar credenciales</button></div></div>',
 '<p class="privacy-note">La frase no abandona este dispositivo. Las credenciales se guardan cifradas con AES-GCM/PBKDF2, no en cookies. Navegador o dispositivo comprometido puede exponer credenciales desbloqueadas.</p>',
 '<p id="real-status" role="status">Sin conexión</p>',
 '<div class="catalog-kind-tabs" id="real-kinds"></div>',
 '<label for="real-category">Categoría</label><select class="catalog-select" id="real-category"></select>',
 '<label for="real-search">Buscar</label><input id="real-search" type="search" autocomplete="off" placeholder="Filtrar en categoría">',
 '<p id="real-count" aria-live="polite"></p><div id="real-list" class="catalog-items"></div>',
 '<section id="real-detail" class="catalog-detail"></section>'
 ].join('')
 const field=(id:string)=>panel.querySelector<HTMLInputElement>('#'+id)!
 const status=panel.querySelector<HTMLElement>('#real-status')!
 const kinds=panel.querySelector<HTMLElement>('#real-kinds')!
 const selector=panel.querySelector<HTMLSelectElement>('#real-category')!
 const search=field('real-search')
 const count=panel.querySelector<HTMLElement>('#real-count')!
 const list=panel.querySelector<HTMLElement>('#real-list')!
 const detail=panel.querySelector<HTMLElement>('#real-detail')!
 let kind:Kind='tv',categories:Category[]=[],items:Item[]=[],epoch=0
 const msg=(t:string)=>{status.textContent=t}
 const entered=():Login=>({username:field('real-username').value.trim(),password:field('real-password').value,accessKey:field('real-access').value})
 const clearInputs=()=>{field('real-username').value='';field('real-password').value='';field('real-access').value=''}
 async function categoriesLoad(){
  const stamp=++epoch
  msg('Cargando categorías reales…')
  categories=await api('categories',kind)
  if(stamp!==epoch)return
  selector.replaceChildren()
  for(const category of categories){const opt=element('option',category.name);opt.value=category.id;selector.append(opt)}
  msg(categories.length+' categorías en '+kind)
  await itemsLoad()
 }
 function paint(){
  const filter=search.value.toLocaleLowerCase('es')
  const rows=items.filter(v=>v.title.toLocaleLowerCase('es').includes(filter))
  count.textContent=rows.length+' visibles / '+items.length+' elementos'
  list.replaceChildren()
  for(const item of rows){
   const b=element('button',item.title)
   b.type='button';b.className='catalog-item'
   b.addEventListener('click',()=>detailsLoad(item))
   list.append(b)
  }
 }
 async function itemsLoad(){
  const stamp=++epoch
  list.replaceChildren();detail.replaceChildren();items=[]
  if(!selector.value){count.textContent='Sin categorías';return}
  msg('Consultando contenido real de '+selector.value+'…')
  const values=await api('items',kind,selector.value)
  if(stamp!==epoch)return
  items=values;search.value='';paint();msg(items.length+' entradas recibidas')
 }
 async function detailsLoad(item:Item){
  detail.replaceChildren(element('h3',item.title))
  if(kind==='tv'){
   detail.append(element('p','Canal '+item.id+' · categoría '+item.categoryId+' · reproducción pendiente'))
   return
  }
  msg('Consultando ficha real…')
  try{
   const result=await api('details',kind,undefined,item.id)
   detail.append(element('p',result.plot||'Sin descripción'))
   if(kind==='series'&&Array.isArray(result.seasons)){
    for(const season of result.seasons){
     detail.append(element('h4','Temporada '+season.number))
     for(const ep of season.episodes)detail.append(element('p','Episodio '+ep.number+' · '+ep.title))
    }
   }
   msg('Ficha cargada')
  }catch{msg('Ficha no disponible')}
 }
 function renderKinds(){
  kinds.replaceChildren()
  for(const row of [{id:'tv',name:'TV'},{id:'vod',name:'Películas'},{id:'series',name:'Series'}] as const){
   const b=element('button',row.name);b.type='button';b.className='catalog-kind'
   b.setAttribute('aria-pressed',String(kind===row.id))
   b.addEventListener('click',()=>{kind=row.id;renderKinds();categoriesLoad().catch(e=>msg((e as Error).message))})
   kinds.append(b)
  }
 }
 renderKinds()
 panel.querySelector('#real-connect')?.addEventListener('click',()=>{
  const data=entered()
  if(!data.username||!data.password||data.accessKey.length<32){msg('Introduce las credenciales y clave POC de 32 caracteres mínimo');return}
  session=data;clearInputs();categoriesLoad().catch(e=>msg((e as Error).message))
 })
 panel.querySelector('#real-save')?.addEventListener('click',async()=>{
  const data=session??entered()
  try{
   if(!data.username||!data.password||data.accessKey.length<32)throw Error('Faltan datos')
   localStorage.setItem(KEY,await encryptLocal(data,field('real-passphrase').value))
   field('real-passphrase').value='';clearInputs();msg('Credenciales cifradas guardadas en este navegador')
  }catch(e){msg('No se guardó: '+(e as Error).message)}
 })
 panel.querySelector('#real-unlock')?.addEventListener('click',async()=>{
  try{
   const stored=localStorage.getItem(KEY)
   if(!stored)throw Error('Sin almacén')
   session=await decryptLocal(stored,field('real-passphrase').value)
   field('real-passphrase').value=''
   await categoriesLoad()
  }catch{msg('No se pudo descifrar o conectar')}
 })
 panel.querySelector('#real-delete')?.addEventListener('click',()=>{
  localStorage.removeItem(KEY);session=null;clearInputs();field('real-passphrase').value=''
  categories=[];items=[];selector.replaceChildren();list.replaceChildren();detail.replaceChildren()
  count.textContent='';msg('Credenciales locales borradas')
 })
 selector.addEventListener('change',()=>itemsLoad().catch(e=>msg((e as Error).message)))
 search.addEventListener('input',paint)
}
