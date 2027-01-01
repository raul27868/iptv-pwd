// Catálogo real: la bóveda se cifra en el navegador; nunca en cookies.
import {vlcIntent,playbackOrigin} from './xtream-playback.ts'
import {mountEventAgenda} from './event-agenda.ts'
import type {RawEvent} from './event-schedule.ts' 
type Kind='tv'|'vod'|'series'
type Login={username:string;password:string;accessKey:string}
type Category={id:string;name:string}
type Item={id:string;categoryId:string;title:string;added?:string;num?:number;containerExtension?:string}
const KEY='iptv.poc.v1.vault'
let session:Awaited<ReturnType<typeof connectXtream>>|null=null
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
const apiErrors:Record<string,string>={
 provider_auth_failed:'El servidor Xtream ha rechazado la autenticación.',
 poc_disabled_or_expired:'El servicio Xtream está desactivado o ha finalizado la ventana semanal.',
 server_not_configured:'El servidor Xtream todavía no está configurado.',
 unauthorized:'Clave privada de la POC incorrecta.',
 access_forbidden:'Acceso Cloudflare no autorizado. Recarga e identifícate.',
 access_not_configured:'Falta configurar el acceso al Worker.',
 access_unavailable:'No se pudo validar el acceso Cloudflare.',
 access_keys_fetch_error:'El Worker no pudo descargar las claves públicas de Access.',
 access_keys_timeout:'El servicio de claves públicas de Access no respondió a tiempo.',
 access_keys_http_error:'El servicio de claves públicas de Access devolvió un error HTTP.',
 access_keys_snapshot_expired:'Las claves públicas temporales de Access han caducado o su fecha no es válida.',
 access_keys_invalid:'La respuesta de claves públicas de Access no es válida.',
 access_key_import_error:'No se pudo importar la clave pública RSA de Access.',
 access_signature_error:'No se pudo ejecutar la verificación criptográfica de Access.',
 quota_unavailable:'No se pudo reservar una consulta de la POC.',
 quota_exhausted_or_rate_limited:'Límite temporal o total de consultas alcanzado. Evita reintentos repetidos.',
 provider_timeout:'El servidor Xtream no respondió a tiempo.',
 provider_unavailable:'No se pudo obtener una respuesta válida del servidor Xtream.',
 provider_http_error:'El servidor Xtream devolvió un error HTTP.',
 provider_redirect:'El servidor Xtream devolvió una redirección no permitida.',
 invalid_credentials:'Revisa las credenciales introducidas.'
}
async function requestApi(account:Login,op:string,kind?:Kind,categoryId?:string,id?:string,fetcher:typeof fetch=fetch):Promise<any>{
 let response:Response
 try{
  response=await fetcher('/api/xtream',{
   method:'POST',credentials:'same-origin',redirect:'error',cache:'no-store',headers:{'content-type':'application/json'},
   body:JSON.stringify({op,kind,categoryId,id,...account})
  })
 }catch{throw new Error('No se pudo contactar con el Worker. Comprueba la red y la sesión Cloudflare Access.')}
 if(!response.headers.get('content-type')?.includes('application/json'))throw new Error('Sesión de Cloudflare Access no disponible; recarga la página')
 let result:any
 try{result=await response.json()}catch{throw new Error('Respuesta no válida del Worker Xtream.')}
 if(!response.ok){
  const code=result?.error
  throw new Error(typeof code==='string'&&Object.hasOwn(apiErrors,code)?apiErrors[code]:'Error de conexión con la API.')
 }
 return result.data
}
// Explicit authentication identical to the Linux diagnostic. Only cache metadata in
// memory for this authenticated session; never persist the catalog or playback URLs.
export async function connectXtream(account:Login,fetcher:typeof fetch=fetch){
 const result=await requestApi(account,'login',undefined,undefined,undefined,fetcher)
 if(result?.authenticated!==true)throw new Error('El servidor no ha confirmado la autenticación Xtream.')
 const origin=playbackOrigin(result.playbackOrigin)
 const expiresAt=Number.isSafeInteger(result.expiresAt)?Number(result.expiresAt):null
 const cache=new Map<string,{until:number;promise:Promise<any>}>()
 function request(op:'categories'|'items'|'details'|'epg',kind:Kind,categoryId?:string,id?:string){
  if(expiresAt!==null&&Date.now()>=expiresAt)return Promise.reject(new Error(apiErrors.poc_disabled_or_expired))
  const key=JSON.stringify([op,kind,categoryId,id])
  const existing=cache.get(key)
  if(existing&&existing.until>Date.now())return existing.promise
  // EPG is not cached; the normal catalog can be refreshed explicitly.
  if(op==='epg')return requestApi(account,op,kind,categoryId,id,fetcher)
  const promise=requestApi(account,op,kind,categoryId,id,fetcher)
  const entry={until:Date.now()+120000,promise}
  if(cache.size>=8)cache.delete(cache.keys().next().value!)
  cache.set(key,entry)
  void promise.then(value=>{
   const large=Array.isArray(value)?value.length>2000:
    Array.isArray(value?.seasons)&&value.seasons.reduce((n:number,s:any)=>n+(Array.isArray(s?.episodes)?s.episodes.length:0),0)>2000
   if(large&&cache.get(key)===entry)cache.delete(key)
  },()=>{if(cache.get(key)===entry)cache.delete(key)})
  return promise
 }
 return {account,origin,expiresAt,request,clearCache:()=>cache.clear()}
}
async function api(op:'categories'|'items'|'details'|'epg',kind:Kind,categoryId?:string,id?:string):Promise<any>{
 if(!session)throw new Error('Debes conectarte')
 return session.request(op,kind,categoryId,id)
}
export function eventRecords(items:Item[],categoryId:string):RawEvent[]{
 if(categoryId!=='226'&&categoryId!=='330')return []
 return items.filter(v=>v.categoryId===categoryId&&/^\d{1,15}$/.test(v.id)&&typeof v.title==='string')
  .map(v=>({name:v.title,stream_id:v.id,category_id:categoryId,added:v.added,num:v.num}))
}
function element<K extends keyof HTMLElementTagNameMap>(tag:K,value=''):HTMLElementTagNameMap[K]{
 const el=document.createElement(tag);el.textContent=value;return el
}
export function mountXtreamReal(root:HTMLElement){
 const found=root.querySelector<HTMLElement>('#xtream-real')
 if(!found)return
 const panel:HTMLElement=found
 panel.innerHTML=[
 '<div class="section-heading"><h2>IPTV · Catálogo real</h2><span class="status" id="real-auth-status" role="status">Sin conexión</span></div>',
 '<details id="real-account"><summary>Cuenta y credenciales</summary>',
 '<div class="xtream-form">',
 '<p id="real-vault" role="status" class="catalog-hint"></p>',
 '<label>Usuario Xtream<input id="real-username" autocomplete="off" autocapitalize="off" spellcheck="false"></label>',
 '<label>Contraseña Xtream<input id="real-password" type="password" autocomplete="off"></label>',
 '<label>Clave privada de la POC<input id="real-access" type="password" autocomplete="off"></label>',
 '<label>Frase de desbloqueo local (12 caracteres mínimo)<input id="real-passphrase" type="password" autocomplete="off"></label>',
 '<div class="form-actions"><button type="button" class="primary" id="real-connect">Conectar</button>',
 '<button type="button" class="secondary" id="real-save">Guardar cifrado</button>',
 '<button type="button" class="secondary" id="real-unlock">Desbloquear y conectar</button>',
 '<button type="button" class="secondary" id="real-lock">Cerrar sesión local</button>',
 '<button type="button" class="secondary" id="real-delete">Borrar credenciales</button></div></div>',
 '<p class="privacy-note">Las credenciales se guardan cifradas solo si eliges Guardar cifrado. Conserva tu frase: al reabrir la PWA tendrás que desbloquearlas. El tramo al proveedor HTTP no está cifrado. VLC recibe el enlace autenticado y puede conservar su historial; desactívalo en VLC si prefieres no guardarlo.</p></details>',
 '<p id="real-expiry" class="privacy-note"></p><p id="real-status" role="status">Conecta con Xtream para explorar.</p>',
 '<div class="catalog-kind-tabs real-kinds" id="real-kinds"></div>',
 '<label for="real-category" class="catalog-label">Categoría</label><select class="catalog-select" id="real-category"></select>',
 '<div class="form-actions"><button type="button" class="secondary" id="real-refresh">Actualizar catálogo</button><button type="button" class="secondary" id="real-toggle" hidden>Ver lista</button></div>',
 '<label for="real-search" class="catalog-label">Buscar en categoría</label><input id="real-search" class="catalog-search" type="search" autocomplete="off" placeholder="Filtrar en categoría">',
 '<p id="real-count" aria-live="polite" class="catalog-count"></p><div id="real-list" class="catalog-items"></div>',
 '<div class="form-actions"><button type="button" id="real-more" class="secondary" hidden>Mostrar más</button></div>',
 '<section id="real-detail" class="catalog-detail" hidden></section><section id="event-agenda" hidden></section>',
 '<p class="privacy-note">En Android, instala VLC y pulsa Reproducir en VLC. El vídeo va directo del proveedor al reproductor; la PWA no retransmite vídeo. Vuelve con el botón Atrás de Android.</p>'
 ].join('')
 const field=(id:string)=>panel.querySelector<HTMLInputElement>('#'+id)!
 const button=(id:string)=>panel.querySelector<HTMLButtonElement>('#'+id)!
 const status=panel.querySelector<HTMLElement>('#real-status')!
 const authStatus=panel.querySelector<HTMLElement>('#real-auth-status')!
 const expiry=panel.querySelector<HTMLElement>('#real-expiry')!
 const accountPanel=panel.querySelector<HTMLDetailsElement>('#real-account')!
 const vault=panel.querySelector<HTMLElement>('#real-vault')!
 const kinds=panel.querySelector<HTMLElement>('#real-kinds')!
 const selector=panel.querySelector<HTMLSelectElement>('#real-category')!
 const search=field('real-search')
 const count=panel.querySelector<HTMLElement>('#real-count')!
 const list=panel.querySelector<HTMLElement>('#real-list')!
 const detail=panel.querySelector<HTMLElement>('#real-detail')!
 const agenda=panel.querySelector<HTMLElement>('#event-agenda')!
 const more=button('real-more'),toggle=button('real-toggle')
 let kind:Kind='tv',categories:Category[]=[],items:Item[]=[],epoch=0
 let connectTicket=0,connecting=false,saving=false,pageSize=100,agendaMode=false
 const msg=(t:string)=>{status.textContent=t}
 const entered=():Login=>({username:field('real-username').value.trim(),password:field('real-password').value,accessKey:field('real-access').value})
 const clearInputs=()=>{field('real-username').value='';field('real-password').value='';field('real-access').value=''}
 const clearDetail=()=>{detail.hidden=true;detail.replaceChildren()}
 const clearRows=()=>{list.replaceChildren();list.hidden=false;search.hidden=false;search.previousElementSibling?.removeAttribute('hidden');count.hidden=false;agenda.hidden=true;agenda.replaceChildren();toggle.hidden=true;more.hidden=true;clearDetail();count.textContent='';items=[];pageSize=100}
 const resetCatalog=()=>{epoch++;categories=[];selector.replaceChildren();clearRows();search.value=''}
 function updateVault(){
  try{
   const has=localStorage.getItem(KEY)!==null
   vault.textContent=has?'Credenciales cifradas guardadas en este dispositivo. Introduce tu frase y pulsa Desbloquear y conectar.':'Aún no hay credenciales guardadas.'
   button('real-unlock').disabled=!has
  }catch{vault.textContent='El navegador no permite el almacenamiento local.';button('real-unlock').disabled=true}
 }
 function updateSession(){
  authStatus.textContent=session?'Xtream conectado':'Sin conexión'
  expiry.textContent=session?.expiresAt?'Disponible hasta '+new Date(session.expiresAt).toLocaleString('es-ES',{dateStyle:'medium',timeStyle:'short'}):''
  selector.disabled=!session
  button('real-refresh').disabled=!session
  button('real-lock').disabled=!session
 }
 function lock(){
  connectTicket++;connecting=false;saving=false;session?.clearCache();session=null;clearInputs();field('real-passphrase').value=''
  resetCatalog();updateSession();accountPanel.open=true
 }
 async function connectAccount(getAccount:()=>Login|Promise<Login>){
  if(connecting||saving)return
  const ticket=++connectTicket
  connecting=true;session?.clearCache();session=null;resetCatalog();updateSession()
  authStatus.textContent='Autenticando…';msg('Comprobando conexión…')
  try{
   const account=await getAccount()
   if(ticket!==connectTicket||!panel.isConnected)return
   if(!account.username||!account.password||account.accessKey.length<32)throw new Error('Introduce credenciales y clave POC de 32 caracteres mínimo.')
   const connected=await connectXtream(account)
   if(ticket!==connectTicket||!panel.isConnected)return
   session=connected;clearInputs();updateSession();msg('Conectado. Cargando catálogo…')
   accountPanel.open=false
   await categoriesLoad()
  }catch(e){
   if(ticket===connectTicket){
    updateSession();if(!session)accountPanel.open=true
    msg((session?'Autenticado, pero no se pudo cargar el catálogo: ':'')+(e as Error).message)
   }
  }finally{if(ticket===connectTicket)connecting=false}
 }
 function play(media:'live'|'movie'|'series',id:string,ext?:string){
  const current=session
  if(!current?.origin||!current.expiresAt){msg('Reproducción no configurada para esta sesión.');return}
  if(Date.now()>=current.expiresAt){msg(apiErrors.poc_disabled_or_expired);return}
  if(!/Android/i.test(navigator.userAgent)){msg('Abre esta PWA desde Chrome en Android con VLC instalado.');return}
  try{
   const intent=vlcIntent(current.origin,current.account,media,id,ext)
   msg('Abriendo VLC. Si no se abre, comprueba que VLC está instalado.')
   window.location.assign(intent)
  }catch{msg('No se pudo abrir VLC para este contenido.')}
 }
 function playButton(media:'live'|'movie'|'series',id:string,ext?:string,label='Reproducir en VLC'){
  const b=element('button',label);b.type='button';b.className='vlc-play'
  b.addEventListener('click',()=>play(media,id,ext))
  return b
 }
 function reportError(e:unknown){if(panel.isConnected)msg(e instanceof Error?e.message:'No se pudo completar la operación.')}
 async function categoriesLoad(preferred?:string){
  const stamp=++epoch,currentKind=kind
  msg('Cargando categorías reales…')
  const received=await api('categories',currentKind)
  if(stamp!==epoch||!panel.isConnected)return
  if(!Array.isArray(received))throw Error('Categorías no válidas.')
  categories=received
  selector.replaceChildren()
  for(const category of categories){const opt=element('option',category.name);opt.value=category.id;selector.append(opt)}
  if(preferred&&categories.some(v=>v.id===preferred))selector.value=preferred
  msg(categories.length+' categorías en '+currentKind)
  await itemsLoad()
 }
 function paint(){
  const filter=search.value.toLocaleLowerCase('es')
  const rows=items.filter(v=>v.title.toLocaleLowerCase('es').includes(filter))
  count.textContent=rows.length+' coincidencias / '+items.length+' elementos · '+Math.min(rows.length,pageSize)+' mostrados'
  list.replaceChildren()
  for(const item of rows.slice(0,pageSize)){
   const b=element('button',item.title)
   b.type='button';b.className='catalog-item'
   b.addEventListener('click',()=>{void detailsLoad(item)})
   list.append(b)
  }
  more.hidden=rows.length<=pageSize||agendaMode
 }
 function renderCatalogMode(){
  const isEvent=kind==='tv'&&['226','330'].includes(selector.value)
  agendaMode=agendaMode&&isEvent
  toggle.hidden=!isEvent;toggle.textContent=agendaMode?'Ver lista':'Ver parrilla'
  agenda.hidden=!agendaMode;list.hidden=agendaMode;search.hidden=agendaMode
  search.previousElementSibling?.toggleAttribute('hidden',agendaMode)
  count.hidden=agendaMode
  clearDetail()
  if(agendaMode){
   more.hidden=true
   mountEventAgenda(panel,selector.value,{records:eventRecords(items,selector.value),onSignal:id=>{if(items.some(v=>v.id===id))play('live',id)}})
  }else{agenda.replaceChildren();paint()}
 }
 async function itemsLoad(){
  const stamp=++epoch,currentKind=kind,category=selector.value
  clearRows()
  if(!category){count.textContent='Sin categorías';return}
  msg('Consultando contenido real…')
  const values=await api('items',currentKind,category)
  if(stamp!==epoch||!panel.isConnected)return
  if(!Array.isArray(values))throw Error('Contenido no válido.')
  items=values.filter((v:Item)=>v.categoryId===category)
  search.value='';agendaMode=currentKind==='tv'&&['226','330'].includes(category)
  renderCatalogMode();msg(items.length+' entradas recibidas')
 }
 async function detailsLoad(item:Item){
  const stamp=++epoch,currentKind=kind
  detail.hidden=false;detail.replaceChildren(element('h3',item.title));detail.scrollIntoView({block:'start',behavior:'smooth'})
  if(currentKind==='tv'){
   detail.append(playButton('live',item.id,'ts'))
   msg('Canal seleccionado');return
  }
  if(currentKind==='vod')detail.append(playButton('movie',item.id,item.containerExtension))
  msg('Consultando ficha real…')
  try{
   const result=await api('details',currentKind,undefined,item.id)
   if(stamp!==epoch||!panel.isConnected)return
   detail.append(element('p',result.plot||'Sin descripción'))
   if(result.genre||result.released)detail.append(element('p',[result.genre,result.released].filter(Boolean).join(' · ')))
   if(currentKind==='series'&&Array.isArray(result.seasons)){
    for(const season of result.seasons){
     const group=element('details'),heading=element('summary','Temporada '+season.number+' · '+season.episodes.length+' episodios')
     group.append(heading);group.className='real-season'
     for(const ep of season.episodes)group.append(playButton('series',ep.id,ep.containerExtension,'▶ Episodio '+ep.number+' · '+ep.title))
     detail.append(group)
    }
   }
   msg('Ficha cargada')
  }catch{if(stamp===epoch&&panel.isConnected)msg('Ficha no disponible')}
 }
 function renderKinds(){
  kinds.replaceChildren()
  for(const row of [{id:'tv',name:'TV'},{id:'vod',name:'Películas'},{id:'series',name:'Series'}] as const){
   const b=element('button',row.name);b.type='button';b.className='catalog-kind'
   b.setAttribute('aria-pressed',String(kind===row.id))
   b.addEventListener('click',()=>{if(connecting)return;if(!session){msg('Conecta primero con Xtream');accountPanel.open=true;return}kind=row.id;resetCatalog();renderKinds();void categoriesLoad().catch(reportError)})
   kinds.append(b)
  }
 }
 renderKinds();updateVault();updateSession();accountPanel.open=!session
 if(session)void categoriesLoad().catch(reportError)
 button('real-connect').addEventListener('click',()=>{void connectAccount(entered)})
 button('real-save').addEventListener('click',async()=>{
  if(connecting||saving)return
  const data=session?.account??entered(),ticket=connectTicket
  saving=true;button('real-save').disabled=true
  try{
   if(!data.username||!data.password||data.accessKey.length<32)throw Error('Faltan datos')
   const encrypted=await encryptLocal(data,field('real-passphrase').value)
   if(ticket!==connectTicket||!panel.isConnected)return
   localStorage.setItem(KEY,encrypted)
   field('real-passphrase').value='';clearInputs();updateVault()
   msg('Credenciales cifradas guardadas en este dispositivo. Conserva la frase de desbloqueo.')
   // Best effort only: clearing site data still removes the vault.
   if(navigator.storage?.persist)void navigator.storage.persist().catch(()=>false)
  }catch(e){if(ticket===connectTicket)msg('No se guardó: '+(e as Error).message)}
  finally{saving=false;button('real-save').disabled=false}
 })
 button('real-unlock').addEventListener('click',()=>{
  void connectAccount(async()=>{
   const stored=localStorage.getItem(KEY)
   if(!stored)throw Error('Sin almacén de credenciales.')
   const account=await decryptLocal(stored,field('real-passphrase').value)
   field('real-passphrase').value=''
   return account
  })
 })
 button('real-lock').addEventListener('click',()=>{lock();msg('Sesión local cerrada. Puedes desbloquear tus credenciales guardadas.')})
 button('real-delete').addEventListener('click',()=>{
  lock();try{localStorage.removeItem(KEY);msg('Credenciales locales borradas')}catch{msg('No se pudo borrar el almacenamiento local.')}
  updateVault()
 })
 button('real-refresh').addEventListener('click',()=>{if(!connecting&&session){const selection=selector.value;session.clearCache();resetCatalog();void categoriesLoad(selection).catch(reportError)}})
 toggle.addEventListener('click',()=>{epoch++;agendaMode=!agendaMode;renderCatalogMode()})
 selector.addEventListener('change',()=>{if(!connecting&&session)void itemsLoad().catch(reportError)})
 search.addEventListener('input',()=>{pageSize=100;paint()})
 more.addEventListener('click',()=>{pageSize+=100;paint()})
}
