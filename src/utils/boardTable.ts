import JSZip from 'jszip';
export function parseDelimited(text:string):string[][] {
 text=text.replace(/^\uFEFF/,'');
 const first=text.split(/\r?\n/)[0]||'';
 const sep=first.includes('\t')?'\t':first.includes(';')&&!first.includes(',')?';':',';
 const rows:string[][]=[];let row:string[]=[],cell='',quoted=false;
 for(let i=0;i<text.length;i++){const ch=text[i];if(ch==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++}else quoted=!quoted}
 else if(!quoted&&ch===sep){row.push(cell);cell=''}
 else if(!quoted&&(ch==='\n'||ch==='\r')){if(ch==='\r'&&text[i+1]==='\n')i++;row.push(cell);if(row.some(Boolean))rows.push(row);row=[];cell=''}
 else cell+=ch}
 row.push(cell);if(row.some(Boolean))rows.push(row);return rows;
}
export async function readBoardTable(file:File):Promise<string[][]>{
 if(!/\.xlsx$/i.test(file.name))return parseDelimited(await file.text());
 const zip=await JSZip.loadAsync(await file.arrayBuffer());
 const xml=async(path:string)=>{const f=zip.file(path);return f?new DOMParser().parseFromString(await f.async('string'),'application/xml'):null};
 const strings=await xml('xl/sharedStrings.xml');
 const shared=Array.from(strings?.getElementsByTagName('si')||[]).map(n=>Array.from(n.getElementsByTagName('t')).map(t=>t.textContent||'').join(''));
 const sheet=await xml('xl/worksheets/sheet1.xml');if(!sheet)throw Error('لم توجد الورقة الأولى');
 return Array.from(sheet.getElementsByTagName('row')).map(r=>{const row:string[]=[];for(const c of Array.from(r.getElementsByTagName('c'))){const letters=(c.getAttribute('r')||'A').replace(/[^A-Z]/g,'');let idx=0;for(const l of letters)idx=idx*26+l.charCodeAt(0)-64;const v=c.getElementsByTagName('v')[0]?.textContent||'';row[Math.max(0,idx-1)]=c.getAttribute('t')==='s'?shared[+v]||'':c.getAttribute('t')==='inlineStr'?Array.from(c.getElementsByTagName('t')).map(t=>t.textContent||'').join(''):v}return Array.from(row,v=>v||'')}).filter(r=>r.some(Boolean));
}
