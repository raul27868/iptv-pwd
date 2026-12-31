// Arranque exclusivamente en loopback del laboratorio D3.3-A, sin acceso a Xtream.
import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'
import { createMockGateway } from './mock-catalog-gateway.mjs'
const token=randomBytes(32).toString('hex')
const handle=createMockGateway({token})
const host='127.0.0.1'
const port=process.env.MOCK_CATALOG_PORT ? Number(process.env.MOCK_CATALOG_PORT) : 8789
if(!Number.isInteger(port)||port<1||port>65535)throw new Error('Puerto local no válido')
const server=createServer(async(req,res)=>{
  // Peticiones tratadas sin forward de headers, body o dirección a otro servidor.
  const path=req.url??'/'
  if(req.headers.host!==host+':'+server.address().port){
    res.writeHead(400,{'Cache-Control':'no-store'});res.end();return
  }
  const headers=new Headers()
  if(typeof req.headers.authorization==='string')headers.set('authorization',req.headers.authorization)
  const response=await handle(new Request('http://127.0.0.1:'+server.address().port+path,{method:req.method,headers}))
  res.writeHead(response.status,Object.fromEntries(response.headers))
  res.end(await response.text())
})
server.listen(port,host,()=>{
  const address=server.address()
  console.log('D3.3-A MOCK LOCAL · 127.0.0.1:'+address.port)
  console.log('Token efímero de DEMOSTRACIÓN (no Xtream): '+token)
  console.log('Ejemplo: curl -i -H "Authorization: Bearer TOKEN" "http://127.0.0.1:'+address.port+'/api/v1/categories?kind=tv"')
  console.log('Solo loopback, sin CORS y sin conexión al proveedor. Detener con Ctrl+C.')
})
