// The same URL shape and whitelist as the user's Linux Xtream browser.
// No URL is fetched, stored, logged or rendered here: only deliver on a deliberate tap.
type Credentials = {username:string; password:string}
type Media = 'live'|'movie'|'series'
const allowed = new Set(['ts','m3u8','mp4','mkv','avi'])
export function playbackOrigin(value:unknown):string|null{
  if(typeof value!=='string'||value.length>300)return null
  try{
    const url=new URL(value)
    return url.protocol==='http:'&&value===url.origin&&url.pathname==='/'&&!url.username&&!url.password?url.origin:null
  }catch{return null}
}
function segment(value:string){
  if(typeof value!=='string'||!value||value.length>128||value==='.'||value==='..'||/[\u0000-\u001f\u007f]/.test(value))throw Error('Credenciales no válidas para reproducción.')
  // RFC 3986 path segment: no raw semicolon, percent, slash, query or intent delimiters.
  try{return encodeURIComponent(value).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase())}
  catch{throw Error('Credenciales no válidas para reproducción.')}
}
export function vlcIntent(origin:unknown,account:Credentials,kind:Media,id:string,container?:string):string{
  const base=playbackOrigin(origin)
  if(!base||!['live','movie','series'].includes(kind)||typeof id!=='string'||!/^\d{1,15}$/.test(id))throw Error('Contenido no válido para reproducción.')
  const ext=typeof container==='string'?container.toLowerCase().replace(/^\./,''):''
  const selected=allowed.has(ext)?ext:kind==='live'?'ts':'mp4'
  // VLC's BROWSABLE ACTION_VIEW filter accepts http video URLs. No credential-bearing
  // fallback URL and no DOM anchor; only invoke from the native click event.
  return 'intent://'+new URL(base).host+'/'+kind+'/'+segment(account.username)+'/'+segment(account.password)+'/'+id+'.'+selected+
    '#Intent;scheme=http;package=org.videolan.vlc;action=android.intent.action.VIEW;type=video/*;end'
}
