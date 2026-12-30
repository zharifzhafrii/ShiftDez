'use strict';
// ShiftDez 2.9.4.3. Parse only a rebuilt, uncompressed workbook in this worker.
importScripts('./xlsx.full.min.js');
const MB=1048576;
function requireSafe(ok,message='Invalid or unsupported Excel archive. Save a new .xlsx copy and retry.'){
 if(!ok)throw Error(message);
}
const table=Uint32Array.from({length:256},(_,n)=>{
 for(let i=0;i<8;i++)n=n&1?0xedb88320^(n>>>1):n>>>1;
 return n;
});
function crc(bytes){
 let n=-1;
 for(const b of bytes)n=table[(n^b)&255]^(n>>>8);
 return (n^-1)>>>0;
}
async function unpack2943(bytes,dates){
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.length);
 const u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true);
 let end=bytes.length-22;
 while(end>=Math.max(0,bytes.length-65557)&&u32(end)!==0x06054b50)end--;
 requireSafe(end>=0&&u32(end)===0x06054b50&&end+22+u16(end+20)===bytes.length&&!u32(end+4));
 const entries=u16(end+10),dir=u32(end+16),cap=(dates?8:32)*MB;
 requireSafe(entries>0&&entries<=512&&entries===u16(end+8)&&dir+u32(end+12)===end);
 let p=dir,total=0,sheets=0;
 const seen=new Set(),parts=[],decode=new TextDecoder('utf-8',{fatal:true});
 for(let i=0;i<entries;i++){
  requireSafe(p+46<=end&&u32(p)===0x02014b50);
  const method=u16(p+10),size=u32(p+24),packed=u32(p+20),len=u16(p+28),local=u32(p+42);
  requireSafe(len>0&&len<=512&&!(u16(p+8)&1)&&[0,8].includes(method)&&local+30<=dir&&u32(local)===0x04034b50&&u16(local+8)===method);
  const name=decode.decode(bytes.subarray(p+46,p+46+len)),key=name.toLowerCase();
  requireSafe(!seen.has(key)&&!name.startsWith('/')&&!name.includes('..')&&!/[\\\x00-\x1f]/.test(name));
  seen.add(key);
  if(/^xl\/worksheets\/[^/]+\.xml$/i.test(name))sheets++;
  total+=size;
  requireSafe(total<=cap&&size<=16*MB&&sheets<=(dates?1:32),'Workbook too large. Export only the required sheets and cells.');
  const start=local+30+u16(local+26)+u16(local+28);
  requireSafe(start+packed<=dir&&decode.decode(bytes.subarray(local+30,local+30+u16(local+26)))===name);
  parts.push({name,method,size,data:bytes.subarray(start,start+packed),sum:u32(p+16)});
  p+=46+len+u16(p+30)+u16(p+32);
 }
 requireSafe(p===end&&sheets&&seen.has('xl/workbook.xml'));
 const cfb=XLSX.CFB,book=cfb.utils.cfb_new();
 let cells=0;
 for(const {name,method,size,data,sum} of parts){
  let out=data;
  if(method===8){
   const reader=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
   out=new Uint8Array(size);let offset=0;
   for(;;){
    const {value,done}=await reader.read();if(done)break;
    if(offset+value.length>size){await reader.cancel();throw Error('Unexpected workbook expansion. Import stopped.')}
    out.set(value,offset);offset+=value.length;
   }
   requireSafe(offset===size);
  }
  requireSafe(out.length===size&&crc(out)===sum);
  if(/\.xml$/i.test(name)){
   const xml=decode.decode(out);
   requireSafe(!/<!DOCTYPE|<!ENTITY/i.test(xml));
   for(const _ of xml.matchAll(/<(?:\w+:)?c\b/g))requireSafe(++cells<=250000,'Too many cells. Export only the roster range.');
  }
  if(size&&!name.endsWith('/'))cfb.utils.cfb_add(book,name,out,{unsafe:true});
 }
 return cfb.write(book,{type:'array',fileType:'zip',compression:false});
}
async function parse2943(file,dates){
 const ext=file.name.split('.').pop().toLowerCase();
 requireSafe(file.size>0&&file.size<=(dates?1:20)*MB&&['xls','xlsx'].includes(ext)&&(!dates||ext==='xlsx'));
 const raw=new Uint8Array(await file.arrayBuffer());
 if(ext==='xls')requireSafe([208,207,17,224,161,177,26,225].every((b,i)=>raw[i]===b));
 const input=ext==='xlsx'?await unpack2943(raw,dates):raw;
 const book=XLSX.read(input,{type:'array',cellHTML:false,cellFormula:dates,bookVBA:false,sheetRows:dates?1002:5001});
 requireSafe(book.SheetNames.length>0&&book.SheetNames.length<=(dates?1:32),'Check the number of worksheets.');
 let area=0;
 for(const n of book.SheetNames){
  const s=book.Sheets[n],ref=s?.['!fullref']||s?.['!ref'];if(!ref)continue;
  const {s:a,e:b}=XLSX.utils.decode_range(ref);
  area+=(b.r-a.r+1)*(b.c-a.c+1);
  requireSafe(a.r>=0&&a.c>=0&&a.r<=b.r&&a.c<=b.c&&b.r<(dates?1001:5000)&&b.c<(dates?3:256)&&area<=1500000,'Sheet too large. Export only the required cells.');
 }
 return {SheetNames:book.SheetNames,Sheets:book.Sheets,Workbook:{WBProps:{date1904:!!book.Workbook?.WBProps?.date1904}}};
}
self.onmessage=async({data})=>{
 try{self.postMessage({book:await parse2943(data.file,data.dates)})}
 catch(e){self.postMessage({error:/^(Invalid or unsupported|Workbook too|Too many|Check the number|Sheet too|Unexpected workbook)/.test(e.message)?e.message:'Cannot read this workbook. Save a fresh Excel copy and use an updated browser.'})}
};
