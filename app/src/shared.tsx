import { useEffect,useState } from 'react'
import { Button,Dialog,DialogSurface,DialogBody,DialogTitle,DialogContent,DialogActions,Spinner } from '@fluentui/react-components'
import {ChevronRight16Regular,ImageOffRegular} from '@fluentui/react-icons'
import {invoke} from '@tauri-apps/api/core'
import type {Notice,Row} from './api'
import {request} from './api'

export function Crumb({parent,title,back}:{parent:string;title:string;back:()=>void}){
  return <div className="crumb"><button className="plain" onClick={back}>{parent}</button><ChevronRight16Regular/><strong>{title}</strong></div>
}
export function Confirm({title,text,action,accept,cancel}:{title:string;text:string;action:string;accept:()=>void;cancel:()=>void}){
  return <Dialog open onOpenChange={(_,d)=>{if(!d.open)cancel()}}><DialogSurface><DialogBody><DialogTitle>{title}</DialogTitle><DialogContent>{text}</DialogContent><DialogActions><Button onClick={cancel}>Abbrechen</Button><Button appearance="primary" onClick={accept}>{action}</Button></DialogActions></DialogBody></DialogSurface></Dialog>
}
export function Photo({id,thumb=false,alt}:{id:number;thumb?:boolean;alt:string}){
  const [src,set]=useState<string>()
  useEffect(()=>{
    let active=true,url=''
    set(undefined)
    invoke<ArrayBuffer>('photo',{id,thumb}).then(bytes=>{
      if(!active)return
      url=URL.createObjectURL(new Blob([bytes],{type:'image/jpeg'}))
      set(url)
    }).catch(()=>{if(active)set('')})
    return ()=>{active=false;if(url)URL.revokeObjectURL(url)}
  },[id,thumb])
  return src===undefined?<Spinner size="small"/>:src?<img alt={alt} src={src}/>:<div className="empty"><ImageOffRegular/>Foto nicht erreichbar</div>
}
export async function exportCsv(ids:number[],notify:Notice){
  try{const file=await request<string|null>('export',{ids});if(file)notify('CSV gespeichert in '+file)}
  catch(e){notify(String(e),true)}
}
export async function printLabels(ids:number[],notify:Notice){
  if(ids.length>200){notify('Bitte höchstens 200 Stufen für einen Druck auswählen.',true);return}
  try{
    const rows=await request<Row[]>('rows',{ids})
    const labels=document.createElement('section')
    labels.id='labels'
    for(const row of rows){
      const label=document.createElement('article')
      for(const field of [row.mineral,row.place,row.code]){
        const line=document.createElement('div')
        line.textContent=field
        label.append(line)
      }
      labels.append(label)
    }
    document.getElementById('labels')?.remove()
    document.body.append(labels)
    window.print()
  }catch(e){notify(String(e),true)}
}
