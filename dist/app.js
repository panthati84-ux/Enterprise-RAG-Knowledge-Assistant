const $=s=>document.querySelector(s), el=(tag,text,click)=>{
 const e=document.createElement(tag); e.textContent=text;if(click)e.onclick=click;return e
}
const icon=d=>'<svg viewBox="0 0 24 24"><path d="'+d+'"/></svg>'
const paths=['M3 10 12 3l9 7v11H3z M9 21v-8h6v8','M12 2 22 20H2z M12 9v4m0 3v.5','M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 14v3','M5 3h14v18l-4-2-3 2-3-2-4 2z M9 8h6m-6 5h4']
const paper='M6 3h8l5 5v13H6z M14 3v6h5M9 13h6m-6 4h4'
const upload='M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5'
for(const [id,d] of Object.entries({library:'M3 4v16M8 4v16M13 4v16M17 4l4 16',add:upload,help:'M12 22a10 10 0 1 1 .01 0 M9 9a3 3 0 1 1 4 3l-1 2m0 3v.1',clip:'M20 11 11 20A6 6 0 0 1 3 12L13 2a4 4 0 0 1 6 6l-10 10a2 2 0 0 1-3-3l9-9',send:'M12 20V4M5 11l7-7 7 7'}))$('#'+id).insertAdjacentHTML('afterbegin',icon(d))
const c=$('canvas').getContext('2d')
c.translate(204,150);c.lineWidth=3
for(let i=0;i<42;i++){
 c.rotate(Math.PI/21);c.strokeStyle='hsl('+(162+i*.9)+' 65% '+(28+i*.55)+'%)'
 c.beginPath();c.ellipse(57,0,87,49,.72,0,Math.PI*2);c.stroke()
}
const side=$('aside'),q=$('#q'),scope=$('#scope'),out=$('#answers'),file=$('#file')
$('#menu').onclick=e=>{e.stopPropagation();side.classList.add('open')}
document.onclick=()=>side.classList.remove('open')
function modal(title,text){
 $('#title').textContent=title;$('#body').textContent=text
 $('dialog').showModal();return $('#body')
}
let docs=(await (await fetch('samples.json')).json()).map(([name,location,text])=>({name,location,text}))
let api=false
try{const r=await (await fetch('/api/info')).json();if(r.atlas){
 api=true;docs=r.docs;$('#status').textContent=r.mode;file.accept+=',.docx'
}}catch{}
function refresh(name=''){
 const names=[...new Set(docs.map(d=>d.name))]
 scope.replaceChildren(new Option('All sources ('+names.length+')',''),...names.map(n=>new Option(n,n)));scope.value=name
}
refresh()
$('#help').onclick=()=>modal('How Atlas works',api?'The FastAPI server indexes uploads. Ask standalone questions and open numbered sources to check each passage.':'Local search ranks matching passages in six fictional sample documents and your uploads. Files and chats stay in this tab until reload. Choose a source to narrow your search. Each question is independent.')
const show=d=>modal(d.name+' · '+d.location,d.text)
$('#library').onclick=()=>{
 const b=modal('Knowledge base',api?'Server documents':'Samples and session uploads')
 for(const name of new Set(docs.map(d=>d.name))){
 const items=docs.filter(d=>d.name===name)
 b.append(el('button',name,()=>{
 const panel=modal(name,'')
 panel.append(el('button','Search this document',()=>{scope.value=name;$('dialog').close();q.focus()}))
 items.forEach(d=>panel.append(el('h4',d.location),el('p',d.text)))
 }))
 }}
$('#clip').onclick=$('#add').onclick=()=>file.click()
const note=t=>$('#note').textContent=t
file.onchange=async()=>{
 const f=file.files[0];if(!f)return
 file.value='';note('Reading document…')
 try{
 if(f.size>10000000||docs.some(d=>d.name===f.name))throw Error('Choose a unique filename under 10 MB.')
 if(api){
 const data=new FormData();data.append('file',f)
 const r=await fetch('/api/upload',{method:'POST',body:data})
 if(!r.ok)throw Error('Could not index file. Check format and server settings.')
 docs.push(...await r.json())
 }else{
 let pages=[]
 if(/\.pdf$/i.test(f.name)){
 const pdf=await import('./pdf.min.mjs');pdf.GlobalWorkerOptions.workerSrc='./pdf.worker.min.mjs'
 const book=await pdf.getDocument({data:await f.arrayBuffer(),isEvalSupported:false}).promise
 for(let i=1;i<=book.numPages;i++)pages.push((await (await book.getPage(i)).getTextContent()).items.map(t=>t.str).join(' '))
 }else if(/\.(txt|md)$/i.test(f.name))pages=[await f.text()]
 else throw Error('Choose a PDF, TXT or Markdown file.')
 const rows=pages.flatMap((p,i)=>(p.trim().match(/[\s\S]{1,900}(?:\s|$)|[\s\S]{1,900}/g)||[]).map((text,j)=>({name:f.name,location:'Page '+(i+1)+' · Passage '+(j+1),text})))
 if(!rows.length)throw Error('No readable text. Try a text-based PDF.')
 docs.push(...rows)
 }
 refresh(f.name);note('Ready to search · '+f.name);q.focus()
 }catch(e){note(e.message)}
}
const words=s=>new Set((s.toLowerCase().match(/[\p{L}\d]+/gu)||[]).filter(w=>w.length>1&&!('the what when where which are how do does is to of for my our with can from and about in we on have should this me tell please'.split(' ').includes(w))).map(w=>w.replace(/s$/,'')))
function search(question,name){
 const terms=words(question)
 const hits=docs.filter(d=>!name||d.name===name).map(d=>{
 const tokens=words(d.name+' '+d.text)
 return [d,[...terms].filter(w=>tokens.has(w)).length]
 }).sort((a,b)=>b[1]-a[1])
 const sources=hits.filter(h=>h[1]&&h[1]===hits[0][1]).slice(0,3).map(h=>h[0])
 return {answer:sources.map((d,i)=>d.text+' ['+(i+1)+']').join('\n\n')||'No matching passage found. Try another keyword or select all sources.',sources}
}
let chat=[],chats=[]
function render(){
 $('#hero').hidden=$('#suggestions').hidden=!!chat.length;out.replaceChildren()
 for(const {question,answer,sources} of chat){
 const section=el('section',answer)
 sources.forEach((d,i)=>section.append(el('button','['+(i+1)+'] '+d.name+' · '+d.location,()=>show(d))))
 out.append(el('h2',question),section)
 }
 if(chats.length)$('#recent').replaceChildren(...chats.map(a=>el('button',a[0].question,()=>{chat=a;render();note('')})))
}
$('#fresh').onclick=()=>{chat=[];render();scope.value='';q.value='';note('');q.focus()}
$('form').onsubmit=async e=>{
 e.preventDefault();const question=q.value.trim(),name=scope.value,target=chat
 if(!question||$('#send').disabled)return
 $('#send').disabled=true;note('Searching…')
 try{
 let result
 if(api){
 const r=await fetch('/api/ask',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question,name})})
 if(!r.ok)throw Error()
 result=await r.json()
 }else result=search(question,name)
 if(!target.length)chats.unshift(target)
 target.push({question,...result});render();note('');q.value='';out.lastChild.scrollIntoView({block:'nearest'})
 }catch{note('Search failed. Check the server connection and retry.')}
 finally{$('#send').disabled=false}
}
;['What is our remote work policy?','How do I handle a P1 incident?','How do I connect to the VPN?','When are expense reports due?'].forEach((t,i)=>{
 const b=el('button',t,()=>{scope.value='';q.value=t;$('form').requestSubmit()})
 b.insertAdjacentHTML('afterbegin',icon(paths[i]));b.append(el('span','↗'))
 b.firstChild.style.cssText=['background:#dcf4eb;color:#087565','background:#fff0dc;color:#aa6111','background:#e4edff;color:#396ac6','background:#f1e8ff;color:#8050bc'][i]
 $('#ideas').append(b)
})
