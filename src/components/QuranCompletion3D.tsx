// @ts-nocheck
/* مؤشر الختمة ثلاثي الأبعاد — منقول كما هو من ملف لمى (quran-completion-3d-source.html).
   التغيير الوحيد: رقم الصفحات يأتي من القراءة الفعلية بدل 107 الثابتة. */
import React, { useEffect, useRef } from 'react';

const CSS = `#quran-completion-white-gradient{font-family:system-ui,-apple-system,"Segoe UI",sans-serif;color:#172e26;--ink:#173d30;--secondary:#536e63;--surface:#fff;--line:#e6ece8;--green:#258b56;--gold:#ae8b50;--hundred-mark:#246e47;--part-mark:#727272;color-scheme:light;background:#fff;border-radius:18px}
#quran-completion-white-gradient *{box-sizing:border-box}
#quran-completion-white-gradient .preview{padding:13px;border-radius:18px;background:#fff}
#quran-completion-white-gradient .qcard{background:var(--surface);border:0;border-radius:16px;padding:18px 16px 16px;max-width:710px;margin:auto;box-shadow:none}
#quran-completion-white-gradient .header{display:flex;flex-wrap:wrap;align-items:flex-start;justify-content:space-between;gap:8px;padding:1px 0}
#quran-completion-white-gradient .header h2{font-size:20px;font-weight:650;margin:0 0 5px}
#quran-completion-white-gradient .header p{font-size:12px;color:var(--secondary);margin:0}
#quran-completion-white-gradient .book-stage{height:448px;position:relative;margin:5px 0 0;direction:ltr}
#quran-completion-white-gradient .book-stage svg{display:block;width:100%;height:100%;overflow:visible}
#quran-completion-white-gradient .legends{display:flex;align-items:center;justify-content:center;gap:8px 12px;flex-wrap:wrap;font-size:11px;color:var(--secondary);margin:4px 0 16px}
#quran-completion-white-gradient .legend{display:flex;gap:6px;align-items:center;white-space:nowrap}
#quran-completion-white-gradient .swatch{width:15px;height:9px;display:inline-block;border-radius:2px}
#quran-completion-white-gradient .tick{width:16px;height:2px;display:inline-block}
#quran-completion-white-gradient input[type=range]{flex:1;min-width:45px;accent-color:var(--green);direction:ltr}
#quran-completion-white-gradient .sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
#quran-completion-white-gradient .completion-chart{margin:0 4px 16px;padding:0}
#quran-completion-white-gradient .chart-labels{display:flex;justify-content:space-between;align-items:flex-end;gap:12px;margin-bottom:8px}
#quran-completion-white-gradient .chart-label{display:flex;flex:1;min-width:0;flex-direction:column;gap:3px;font-size:12px;color:#63716a;line-height:1.4}
#quran-completion-white-gradient .chart-label:last-child{text-align:left}
#quran-completion-white-gradient .chart-label strong{font-size:17px;font-weight:600;color:#246e47;white-space:normal;overflow-wrap:anywhere}
#quran-completion-white-gradient .chart-label:last-child strong{color:#6c756f}
#quran-completion-white-gradient .chart-track{height:11px;background:#e8ece8;border-radius:6px;overflow:hidden;display:flex;direction:rtl}
#quran-completion-white-gradient .chart-fill{height:100%;background:linear-gradient(to left,#17613a 0%,#2b9658 55%,#71e79b 100%);width:17.7152%;border-radius:0 6px 6px 0;transition:width .18s ease-out}
@media(prefers-reduced-motion:reduce){#quran-completion-white-gradient .chart-fill{transition:none}}
#quran-completion-white-gradient .book-stage svg{touch-action:none;user-select:none;-webkit-user-select:none}
#quran-completion-white-gradient .rotate-hint{text-align:center;font-size:12px;color:#75827a;margin:-4px 0 14px}
#quran-completion-white-gradient .parts-index{margin:0 0 18px;max-width:100%}
#quran-completion-white-gradient .parts-index-label{font-size:12px;color:#65746b;margin-bottom:7px}
#quran-completion-white-gradient .parts-grid{display:grid;grid-template-columns:repeat(10,minmax(0,1fr));gap:var(--part-gap,4px);direction:rtl}
#quran-completion-white-gradient .part-cell{font-size:11px;color:#64736b;aspect-ratio:1;min-width:0;display:grid;place-items:center;border-radius:3px;background:#e7ebe9;line-height:1}
#quran-completion-white-gradient .book-narrow .chart-label strong{font-size:14px}
#quran-completion-white-gradient .book-narrow .chart-labels{gap:7px}
#quran-completion-white-gradient .page-unit{font-size:11px;font-weight:400}`;

const MARKUP = `<div class="preview">
<section class="qcard" aria-label="مؤشر ختمة القرآن">
  <div class="header"><div><h2>ختمة القرآن</h2><p>مصحف المدينة · 604 صفحات</p></div></div>
  <div class="book-stage"><svg id="qc-svg" role="img" aria-label="مصحف مجسم، الصفحات المقروءة خضراء مضيئة وغير المقروءة بيضاء مع ظلال، وحدود الأجزاء وعلامات كل مئة صفحة"></svg></div>
  <div class="rotate-hint">اسحب المصحف لتغيير زاوية العرض</div>
  <div class="parts-index" id="qc-parts-index" aria-label="الأجزاء الثلاثون">
    <div class="parts-index-label">الأجزاء</div><div class="parts-grid" id="qc-parts-grid"></div>
  </div>
  <div class="completion-chart" aria-label="إحصائية الصفحات المنجزة والمتبقية">
    <div class="chart-labels" aria-live="polite">
      <div class="chart-label"><span>الصفحات المنجزة</span><strong><span id="qc-done-count">107</span> <small class="page-unit" aria-label="صفحة">ص</small> · <span id="qc-done-percent">17.7٪</span></strong></div>
      <div class="chart-label"><span>الصفحات المتبقية</span><strong><span id="qc-left-count">497</span> <small class="page-unit" aria-label="صفحة">ص</small> · <span id="qc-left-percent">82.3٪</span></strong></div>
    </div>
    <div class="chart-track" id="qc-chart" role="progressbar" aria-label="نسبة الصفحات المنجزة" aria-valuenow="107" aria-valuemin="0" aria-valuemax="604"><div class="chart-fill" id="qc-chart-fill"></div></div>
  </div>
  <div class="legends">
    <span class="legend"><i class="swatch" style="background:linear-gradient(135deg,#a6f9bd 0%,#4bd783 42%,#218b51 100%)"></i>مقروءة</span>
    <span class="legend"><i class="swatch" style="background:#fff;box-shadow:inset 0 0 0 1px #d5dcd7"></i>متبقية</span>
    <span class="legend" style="color:var(--part-mark)"><i class="tick" style="height:1px;background:var(--part-mark)"></i>بداية الجزء</span>
    <span class="legend" style="color:var(--hundred-mark)"><i class="tick" style="height:1.8px;background:var(--hundred-mark)"></i>كل 100 صفحة</span>
  </div>
</section>`;

function mount(root, initialPages) {
const svg=root.querySelector('#qc-svg');
const starts=[1,22,42,62,82,102,121,142,162,182,201,222,242,262,282,302,322,342,362,382,402,422,442,462,482,502,522,542,562,582],total=604;
const surahs=[[1,"الفاتحة"],[2,"البقرة"],[50,"آل عمران"],[77,"النساء"],[106,"المائدة"],[128,"الأنعام"],[151,"الأعراف"],[177,"الأنفال"],[187,"التوبة"],[208,"يونس"],[221,"هود"],[235,"يوسف"],[249,"الرعد"],[255,"إبراهيم"],[262,"الحجر"],[267,"النحل"],[282,"الإسراء"],[293,"الكهف"],[305,"مريم"],[312,"طه"],[322,"الأنبياء"],[332,"الحج"],[342,"المؤمنون"],[350,"النور"],[359,"الفرقان"],[367,"الشعراء"],[377,"النمل"],[385,"القصص"],[396,"العنكبوت"],[404,"الروم"],[411,"لقمان"],[415,"السجدة"],[418,"الأحزاب"],[428,"سبإ"],[434,"فاطر"],[440,"يس"],[446,"الصافات"],[453,"ص"],[458,"الزمر"],[467,"غافر"],[477,"فصلت"],[483,"الشورى"],[489,"الزخرف"],[496,"الدخان"],[499,"الجاثية"],[502,"الأحقاف"],[507,"محمد"],[511,"الفتح"],[515,"الحجرات"],[518,"ق"],[520,"الذاريات"],[523,"الطور"],[526,"النجم"],[528,"القمر"],[531,"الرحمن"],[534,"الواقعة"],[537,"الحديد"],[542,"المجادلة"],[545,"الحشر"],[549,"الممتحنة"],[551,"الصف"],[553,"الجمعة"],[554,"المنافقون"],[556,"التغابن"],[558,"الطلاق"],[560,"التحريم"],[562,"الملك"],[564,"القلم"],[566,"الحاقة"],[568,"المعارج"],[570,"نوح"],[572,"الجن"],[574,"المزمل"],[575,"المدثر"],[577,"القيامة"],[578,"الإنسان"],[580,"المرسلات"],[582,"النبأ"],[583,"النازعات"],[585,"عبس"],[586,"التكوير"],[587,"الانفطار"],[587,"المطففين"],[589,"الانشقاق"],[590,"البروج"],[591,"الطارق"],[591,"الأعلى"],[592,"الغاشية"],[593,"الفجر"],[594,"البلد"],[595,"الشمس"],[595,"الليل"],[596,"الضحى"],[596,"الشرح"],[597,"التين"],[597,"العلق"],[598,"القدر"],[598,"البينة"],[599,"الزلزلة"],[599,"العاديات"],[600,"القارعة"],[600,"التكاثر"],[601,"العصر"],[601,"الهمزة"],[601,"الفيل"],[602,"قريش"],[602,"الماعون"],[602,"الكوثر"],[603,"الكافرون"],[603,"النصر"],[603,"المسد"],[604,"الإخلاص"],[604,"الفلق"],[604,"الناس"]];
const currentSurah=p=>surahs.findLast(r=>r[0]<=Math.max(1,p))[1];
let progress=initialPages;
const NS='http://www.w3.org/2000/svg';
const elem=(tag,attrs,parent=svg)=>{const el=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v);parent.appendChild(el);return el;};
const poly=(p,fill,stroke='none',sw=1,parent=svg)=>elem('polygon',{points:p.map(a=>a.join(',')).join(' '),fill,stroke,'stroke-width':sw,'stroke-linejoin':'round'},parent);
const line=(x1,y1,x2,y2,style,parent=svg)=>elem('line',{x1,y1,x2,y2,...style},parent);
const softPoly=(points,fill,stroke='#194a35',sw=2,radius=4)=>{
 const corners=points.map((v,i)=>{
  const prev=points[(i+points.length-1)%points.length],next=points[(i+1)%points.length];
  const a=Math.hypot(prev[0]-v[0],prev[1]-v[1]),b=Math.hypot(next[0]-v[0],next[1]-v[1]);
  const d=Math.min(radius,a*.24,b*.24);
  return {v,a:[v[0]+(prev[0]-v[0])*d/a,v[1]+(prev[1]-v[1])*d/a],b:[v[0]+(next[0]-v[0])*d/b,v[1]+(next[1]-v[1])*d/b]};
 });
 const path=corners.map((q,i)=>(i?'L':'M')+q.a.join(' ')+' Q'+q.v.join(' ')+' '+q.b.join(' ')).join(' ')+' Z';
 return elem('path',{d:path,fill,stroke,'stroke-width':sw,'stroke-linecap':'round','stroke-linejoin':'round'});
};
const txt=(x,y,label,style={},parent=svg)=>{const el=elem('text',{x,y,'dominant-baseline':'middle',...style},parent);el.textContent=label;return el};
let yaw=-0.83, pitch=0.47, pagePicker=null;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
function draw(){
 const w=Math.max(280,svg.clientWidth||600);
 const compact=w<410;
 const W=Math.min(235,(w-106)/1.85), D=W*1.45, H=W*.52, cap=Math.max(5,W*.035), over=Math.max(3,W*.023);
 const L=-W/2, R=W/2, B=-D/2, F=D/2, T=H/2, U=-H/2;
 const spineT=cap, capRight=R+spineT;
 // The upper cover hinges around the right-hand binding; the binding thickness equals the boards.
 const angle=11*Math.PI/180, ca=Math.cos(angle), sa=Math.sin(angle);
 const lift=([x,y,z])=>[capRight+(x-capRight)*ca+(y-T)*sa,T-(x-capRight)*sa+(y-T)*ca,z];
 const cy=Math.cos(yaw), sy=Math.sin(yaw), cp=Math.cos(pitch), sp=Math.sin(pitch);
 // Orthographic 3D camera with independent yaw and elevation. Every face shares one world-space model.
 const raw=([x,y,z])=>[x*cy-z*sy, x*sy*sp-y*cp+z*cy*sp];
 // Rounded rectangular boards share one continuous 3D footprint.
 const left=L-over,right=capRight,back=B-over,fore=F+over;
 const freeRadius=Math.max(5,W*.049),hingeRadius=Math.max(3,cap*.9);
 const footprint=[];
 for(const [x,z,r,a] of [[left+freeRadius,back+freeRadius,freeRadius,180],[right-hingeRadius,back+hingeRadius,hingeRadius,270],[right-hingeRadius,fore-hingeRadius,hingeRadius,0],[left+freeRadius,fore-freeRadius,freeRadius,90]]){
  for(let k=0;k<=8;k++){
   const t=(a+k*90/8)*Math.PI/180;
   footprint.push([x+r*Math.cos(t),z+r*Math.sin(t)]);
  }
 }
 const corners=[];
 for(const [x,z] of footprint){
  for(const y of [U-cap,U])corners.push(raw([x,y,z]));
  for(const y of [T,T+cap])corners.push(raw(lift([x,y,z])));
 }
 for(const x of [L,R])for(const z of [B,F])for(const y of [U,T])corners.push(raw([x,y,z]));
 const minX=Math.min(...corners.map(p=>p[0])),maxX=Math.max(...corners.map(p=>p[0]));
 const minY=Math.min(...corners.map(p=>p[1])),maxY=Math.max(...corners.map(p=>p[1]));
 const tx=(w-maxX-minX)/2+14, ty=22-minY, h=Math.ceil(maxY-minY+52);
 const P=v=>{const q=raw(v);return [q[0]+tx,q[1]+ty]};
 const face=(pts,fill,outline='none',width=1)=>poly(pts.map(P),fill,outline,width);
 const stroke=(a,b,color,sw=1,opacity=1)=>{const q=P(a),r=P(b);return line(q[0],q[1],r[0],r[1],{stroke:color,'stroke-width':sw,'stroke-opacity':opacity,'stroke-linecap':'round'});};
 const front=(hi,lo,l=L,r=R,f=F)=>[[l,hi,f],[r,hi,f],[r,lo,f],[l,lo,f]];
 const side=(hi,lo,l=L,b=B,f=F)=>[[l,hi,b],[l,hi,f],[l,lo,f],[l,lo,b]];
 const surface=(y,l=L,r=R,b=B,f=F)=>[[l,y,b],[r,y,b],[r,y,f],[l,y,f]];
 const pageY=p=>T-H*p/604;
 const markY=pageY(progress);
 svg.setAttribute('viewBox',`0 0 ${w} ${h}`);
 if(Math.abs(svg.parentElement.clientHeight-h)>1)svg.parentElement.style.height=h+'px';
 const parts=root.querySelector('#qc-parts-index'),scale=(svg.clientWidth||w)/w;
 const bookWidth=(maxX-minX)*scale,bookLeft=(minX+tx)*scale,bookRight=(w-maxX-tx)*scale;
 // Every element above and below the book shares its projected left and right edges.
 for(const block of root.querySelectorAll('.header,.rotate-hint,.parts-index,.completion-chart,.legends')){
  block.style.width=bookWidth+'px';
  block.style.marginLeft=bookLeft+'px';
  block.style.marginRight=bookRight+'px';
 }
 root.querySelector('.qcard').classList.toggle('book-narrow',bookWidth<230);
 parts.style.setProperty('--part-gap',Math.max(1,Math.min(5,(bookWidth-130)/32))+'px');
 svg.innerHTML='';
 const defs=elem('defs',{});
 // Directional lighting: a smooth matte emerald cover, illuminated from the upper left.
 // Each real 3D face uses its own normal, and the gradient updates when the book turns.
 function coverFill(id,points,normal,base=[27,68,45]){
  const length=Math.hypot(...normal)||1,n=normal.map(v=>v/length);
  const depth=n[0]*sy+n[2]*cy;
  const cameraNormal=[n[0]*cy-n[2]*sy,depth*sp-n[1]*cp,depth*cp+n[1]*sp];
  const light=[-.45,-.65,.612];
  const lambert=Math.max(0,cameraNormal.reduce((sum,v,i)=>sum+v*light[i],0));
  const exposure=.66+.47*lambert;
  const pts=points.map(P),v=[.61,.7924];
  const along=pts.map(p=>p[0]*v[0]+p[1]*v[1]);
  const start=Math.min(...along),end=Math.max(...along);
  const cx=pts.reduce((sum,p)=>sum+p[0],0)/pts.length,cy0=pts.reduce((sum,p)=>sum+p[1],0)/pts.length;
  const ct=cx*v[0]+cy0*v[1];
  const gradient=elem('linearGradient',{id,gradientUnits:'userSpaceOnUse',x1:cx+v[0]*(start-ct),y1:cy0+v[1]*(start-ct),x2:cx+v[0]*(end-ct),y2:cy0+v[1]*(end-ct)},defs);
  const tone=(mult,extra=0)=>'rgb('+base.map((c,i)=>Math.max(0,Math.min(255,Math.round(c*exposure*mult+extra*[.82,1,.78][i])))).join(',')+')';
  for(const [offset,color] of [['0%',tone(1.28,5)],['38%',tone(1.09,1)],['100%',tone(.70)]])elem('stop',{offset,'stop-color':color},gradient);
  return `url(#${id})`;
 }
 // One continuous leather finish for both cover rims and the curved spine.
 const joinedEdge=coverFill('joined-leather-edge',[[left,T+cap,back],[right,T+cap,fore],[right,U-cap,fore],[left,U-cap,back]],[-1,0,1],[30,72,48]);
 function hardcover(hi,lo,id,transform=v=>v){
  const o=transform([0,0,0]),normal=v=>transform(v).map((x,i)=>x-o[i]);
  const top=footprint.map(([x,z])=>transform([x,hi,z]));
  const bottom=footprint.map(([x,z])=>transform([x,lo,z]));
  const N=footprint.length,visible=footprint.map(([x,z],i)=>{
   const [nx,nz]=footprint[(i+1)%N],n=normal([nz-z,0,x-nx]);
   return n[0]*sy*cp+n[1]*sp+n[2]*cy*cp>0;
  });
  const start=visible.findIndex((v,i)=>v&&!visible[(i+N-1)%N]);
  // Continuous edge surface follows the rounded corners, without separate side seams.
  if(start>=0){
   const ids=[start];let i=start;
   while(visible[i]&&ids.length<=N){i=(i+1)%N;ids.push(i);}
   const band=ids.map(i=>top[i]).concat(ids.slice().reverse().map(i=>bottom[i]));
   face(band,joinedEdge);
  }
  face(top,coverFill(id+'-rounded-top',top,normal([0,1,0]),[30,76,50]));
 }
 // Luminous emerald paper with darker interior shading; the unread stack is shaded white.
 function paperFill(id,colors){
  const gradient=elem('linearGradient',{id,x1:'0%',y1:'0%',x2:'100%',y2:'100%'},defs);
  for(const [offset,color] of colors)elem('stop',{offset,'stop-color':color},gradient);
  return `url(#${id})`;
 }
 const readSide=paperFill('read-paper-side',[['0%','#a1f4b7'],['25%','#68e79a'],['62%','#3ec879'],['100%','#218750']]);
 const readFront=paperFill('read-paper-front',[['0%','#72e69b'],['30%','#5bdd8b'],['65%','#37bb6d'],['100%','#207c46']]);
 const readTop=paperFill('read-paper-top',[['0%','#a6f9bd'],['60%','#58dc89'],['100%','#1f8d50']]);
 const unreadSide=paperFill('unread-paper-side',[['0%','#ffffff'],['75%','#ffffff'],['100%','#f9fbf9']]);
 const unreadFront=paperFill('unread-paper-front',[['0%','#ffffff'],['85%','#ffffff'],['100%','#fcfdfc']]);
 // Lower cover, page block, then upper cover, drawn in occlusion order.
 hardcover(U,U-cap,'lower-cover');
 face([[L,T,B],[L,T,F],[R,T,F],[R,U,F],[L,U,F],[L,U,B]],unreadSide);
 face(front(T,U),unreadFront);
 // Soft interior shade on the white paper, confined to its own right-hand binding edge.
 if(progress<total){
  const quiet=front(markY,U),p=quiet.map(P),o=p[0];
  const u=[p[1][0]-o[0],p[1][1]-o[1]],v=[p[3][0]-o[0],p[3][1]-o[1]];
  const shade=elem('linearGradient',{id:'unread-inner-shadow',gradientUnits:'userSpaceOnUse',x1:0,y1:0,x2:1,y2:0,gradientTransform:`matrix(${u[0]} ${u[1]} ${v[0]} ${v[1]} ${o[0]} ${o[1]})`},defs);
  for(const [offset,alpha] of [['0%',0],['70%',0],['90%',.025],['100%',.09]])elem('stop',{offset,'stop-color':'#89968d','stop-opacity':alpha},shade);
  face(quiet,'url(#unread-inner-shadow)');
 }
 if(progress>0){
  face([[L,T,B],[L,T,F],[R,T,F],[R,markY,F],[L,markY,F],[L,markY,B]],readSide);
  face(front(T,markY),readFront);
 }
 face(surface(T,L,R,B,F),progress>0?readTop:'#ffffff');
 // An emissive emerald sheet rests on the top of the completed stack.
 // The light falls softly down only the completed green pages, never onto the background.
 if(progress>0){
  function glowingFace(id,points){
   const p=points.map(P),o=p[0],u=[p[1][0]-o[0],p[1][1]-o[1]],v=[p[3][0]-o[0],p[3][1]-o[1]];
   const gradient=elem('linearGradient',{id,gradientUnits:'userSpaceOnUse',x1:0,y1:0,x2:0,y2:1,gradientTransform:`matrix(${u[0]} ${u[1]} ${v[0]} ${v[1]} ${o[0]} ${o[1]})`},defs);
   for(const [offset,alpha] of [['0%',.54],['13%',.32],['38%',.09],['75%',0],['100%',0]])elem('stop',{offset,'stop-color':'#53df83','stop-opacity':alpha},gradient);
   face(points,`url(#${id})`);
  }
  glowingFace('achievement-side',side(T,markY));
  glowingFace('achievement-front',front(T,markY));
  // Inward shadow along the bound edge, clipped to the read paper face.
  const inner=front(T,markY),p=inner.map(P),o=p[0];
  const u=[p[1][0]-o[0],p[1][1]-o[1]],v=[p[3][0]-o[0],p[3][1]-o[1]];
  const shade=elem('linearGradient',{id:'read-inner-shadow',gradientUnits:'userSpaceOnUse',x1:0,y1:0,x2:1,y2:0,gradientTransform:`matrix(${u[0]} ${u[1]} ${v[0]} ${v[1]} ${o[0]} ${o[1]})`},defs);
  for(const [offset,alpha] of [['0%',0],['55%',0],['82%',.12],['100%',.35]])elem('stop',{offset,'stop-color':'#123d26','stop-opacity':alpha},shade);
  face(inner,'url(#read-inner-shadow)');
  const sheet=paperFill('achievement-sheet',[['0%','#b9ffce'],['45%','#6aed99'],['100%','#258c50']]);
  face(surface(T,L,R,B,F),sheet);
  const edge=[[L,T,B],[L,T,F],[R,T,F]].map(P);
  elem('path',{d:'M'+edge.map(p=>p.join(' ')).join(' L'),fill:'none',stroke:'#9affb4','stroke-width':1.7,'stroke-linejoin':'round','stroke-linecap':'round'});
 }
 // Fine, readable paper-edge lines on the short front face, at actual page positions.
 // Sample only the visible resolution so the 604 paper edges do not merge into opaque bands.
 const pageStep=Math.max(1,Math.ceil(604*1.45/(H*cp)));
 for(let p=pageStep;p<604;p+=pageStep){
  const y=pageY(p),read=p<=progress;
  stroke([L+.4,y,F],[R-.4,y,F],read?'#236e43':'#cdd5cf',.48,read?.52:.40);
 }
 // Every section boundary and hundred-page mark exists at its true vertical coordinate.
 function mark(p,color,sw,opacity=.82){
  const y=pageY(p);
  const points=[[L,y,B],[L,y,F],[R,y,F]].map(P);
  elem('path',{d:'M'+points.map(p=>p.join(' ')).join(' L'),fill:'none',stroke:color,'stroke-width':sw,'stroke-opacity':opacity,'stroke-linejoin':'round','stroke-linecap':'round'});
 }
 for(let j=1;j<starts.length;j++)mark(starts[j]-1,'var(--part-mark)',1,1);
 for(let p=100;p<=600;p+=100)mark(p,'var(--hundred-mark)',1.8,1);
 if(progress>0&&progress<604){
  mark(progress,'#1c6941',2);
  const pin=P([R-3,markY,F]);elem('circle',{cx:pin[0],cy:pin[1],r:2.6,fill:'#f9e7a9',stroke:'#21623c','stroke-width':1});
 }
 // The spine follows the very same rounded footprint as the covers.
 // It extends continuously from the lower board's underside to the upper board's hinge.
 const join=R-.45;
 const bindTop=[[join,T,back],...footprint.filter(([x,z])=>x>=right-hingeRadius-1e-6).map(([x,z])=>[x,T,z]),[join,T,fore]];
 face(bindTop,coverFill('binding-top',bindTop,[0,1,0],[28,69,46]));
 const hinge=[[join,T,back],[join,T,fore],lift([join,T,fore]),lift([join,T,back])];
 face(hinge,joinedEdge);
 // The inner return abuts the paper exactly; the outside end curves into the board rims.
 face([[join,T,F],[join,T,fore],[join,U,fore],[join,U,F]],joinedEdge);
 const endProfile=[[join,fore],[right-hingeRadius,fore]];
 const visibleAngle=-yaw;
 for(let k=1;k<=12;k++){
  const theta=Math.PI/2-(Math.PI/2-visibleAngle)*k/12;
  endProfile.push([right-hingeRadius+hingeRadius*Math.cos(theta),fore-hingeRadius+hingeRadius*Math.sin(theta)]);
 }
 const outside=endProfile.map(([x,z])=>lift([x,T+cap,z])).concat(endProfile.slice().reverse().map(([x,z])=>[x,U-cap,z]));
 face(outside,joinedEdge);
 hardcover(T+cap,T,'upper-cover',lift);
 // The matte cover has no decorative frame or background shadow.
 // Keep both numerical scales upright, independent of camera rotation.
 const rightStart=P([capRight,T,F+over]),leftStart=P([L,T,B]);
 txt(rightStart[0]+10,rightStart[1]-15,'الجزء',{'font-size':11,fill:'var(--part-mark)'});
 txt(leftStart[0]-10,leftStart[1]-15,'صفحة',{'text-anchor':'end','font-size':11,fill:'var(--hundred-mark)'});
 const partLabels=H*cp>85?[1,5,10,15,20,25,30]:[1,15,30];
 for(let j=0;j<starts.length;j++){
  const q=P([capRight,pageY(starts[j]-1),F+over]);
  if(partLabels.includes(j+1)){
   line(q[0],q[1],q[0]+5,q[1],{stroke:'var(--part-mark)','stroke-width':1});
   txt(q[0]+9,q[1]+1,String(j+1),{'font-size':11,'font-weight':400,fill:'var(--part-mark)'});
  }
 }
 const milestones=H*cp>90?[1,100,200,300,400,500,604]:[1,300,604];
 for(const p of milestones){
  const q=P([L,pageY(p===1?0:p),B]);
  line(q[0]-5,q[1],q[0],q[1],{stroke:'var(--hundred-mark)','stroke-width':1.8});
  txt(q[0]-9,q[1],String(p),{'font-size':12,'font-weight':400,'text-anchor':'end',fill:'var(--hundred-mark)'});
 }
 const pct=P([L,markY,B]);
 const badgeW=46,badgeX=Math.max(0,pct[0]-78);
 elem('rect',{x:badgeX,y:pct[1]-10,width:badgeW,height:20,rx:5,fill:'#267c4e'});
 txt(badgeX+badgeW/2,pct[1],(progress*100/604).toFixed(1)+'٪',{'text-anchor':'middle','font-size':11,'font-weight':600,fill:'#fff'});
 // The cover is the large green surface of a real closed book, keeping the number legible without inflating page thickness.
 if(progress>0){
  const center=P(lift([-W*.035,T+cap,0])), name=currentSurah(progress);
  let size=compact?32:50;
  const gap=7,nameSize=compact?11:13;
  const room=Math.max(80,Math.min((W*cy+D*(-sy))*.66,190));
  const g=elem('g',{'pointer-events':'none',transform:`translate(${center[0]} ${center[1]})`});
  const style='filter:drop-shadow(0px 2px 2px #112d20a0);';
  const n=txt(0,0,String(progress),{'font-size':size,'font-weight':700,'text-anchor':'middle',fill:'#fff',style},g);
  const nameEl=txt(0,0,name,{'font-size':nameSize,'font-weight':400,'text-anchor':'middle',fill:'#fff',style},g);
  let nw=n.getComputedTextLength(),sw=nameEl.getComputedTextLength();
  if(nw+gap+sw>room){size=Math.max(22,size*(Math.max(20,room-gap-sw))/Math.max(nw,1));n.setAttribute('font-size',size);nw=n.getComputedTextLength();}
  if(nw+gap+sw>room){sw=Math.max(18,room-nw-gap);nameEl.setAttribute('textLength',sw);nameEl.setAttribute('lengthAdjust','spacingAndGlyphs');}
  const totalW=nw+gap+sw;
  n.setAttribute('x',totalW/2-nw/2);n.setAttribute('y',0);
  nameEl.setAttribute('x',-totalW/2+sw/2);nameEl.setAttribute('y',size*.08);
 }
 // Pick a page by inverting the real projected face; also works after rotating the camera.
 const faces=[front(T,U),side(T,U)];
 pagePicker=(sx,sy)=>{
  for(const f of faces){
   const a=P(f[0]),b=P(f[1]),d=P(f[3]),ax=b[0]-a[0],ay=b[1]-a[1],bx=d[0]-a[0],by=d[1]-a[1];
   const det=ax*by-ay*bx;if(Math.abs(det)<.001)continue;
   const x=sx-a[0],y=sy-a[1],u=(x*by-y*bx)/det,v=(ax*y-ay*x)/det;
   if(u>=0&&u<=1&&v>=0&&v<=1)return Math.ceil(v*604);
  }
  return null;
 };
}
let drag=null;
svg.addEventListener('pointerdown',e=>{
 drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,pitch,moved:false};
 try{svg.setPointerCapture(e.pointerId);}catch(_){}
});
svg.addEventListener('pointermove',e=>{
 if(!drag||e.pointerId!==drag.id)return;
 const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
 if(Math.hypot(dx,dy)>4)drag.moved=true;
 if(!drag.moved)return;
 yaw=clamp(drag.yaw+dx*.008,-1.38,-.18);
 pitch=clamp(drag.pitch+dy*.006,.15,.66);
 draw();
});
svg.addEventListener('pointerup',e=>{
 if(!drag||e.pointerId!==drag.id)return;
 if(!drag.moved&&pagePicker){
  const b=svg.getBoundingClientRect(),v=svg.getAttribute('viewBox').split(/\s+/).map(Number);
  const p=pagePicker((e.clientX-b.left)*v[2]/b.width,(e.clientY-b.top)*v[3]/b.height);
  if(p!==null)setProgress(p);
 }
 drag=null;
 try{svg.releasePointerCapture(e.pointerId);}catch(_){}
});
svg.addEventListener('pointercancel',()=>{drag=null;});
function setProgress(value,redraw=true){
 progress=Math.max(0,Math.min(total,Math.round(Number(value)||0)));
 const grid=root.querySelector('#qc-parts-grid');grid.innerHTML='';
 for(let k=0;k<starts.length;k++){
  const start=starts[k],end=k===29?605:starts[k+1],length=end-start;
  const done=Math.max(0,Math.min(length,progress-start+1)),pct=100*done/length;
  const cell=document.createElement('div');cell.className='part-cell';cell.textContent=k+1;
  cell.style.backgroundColor='#e7ebe9';
  if(pct>0){
   cell.style.backgroundImage='linear-gradient(145deg,#56ca83 0%,#26844e 43%,#17613a 100%)';
   cell.style.backgroundSize=pct+'% 100%';
   cell.style.backgroundPosition='right center';
   cell.style.backgroundRepeat='no-repeat';
  }
  if(pct>=60)cell.style.color='#fff';
  cell.setAttribute('aria-label',`الجزء ${k+1}: ${done} من ${length} صفحة`);grid.appendChild(cell);
 }
 root.querySelector('#qc-done-count').textContent=progress;
 root.querySelector('#qc-left-count').textContent=total-progress;
 root.querySelector('#qc-done-percent').textContent=(progress*100/total).toFixed(1)+'٪';
 root.querySelector('#qc-left-percent').textContent=((total-progress)*100/total).toFixed(1)+'٪';
 root.querySelector('#qc-chart-fill').style.width=(progress*100/total)+'%';
 root.querySelector('#qc-chart-fill').style.borderRadius=progress===total?'6px':'0 6px 6px 0';
 root.querySelector('#qc-chart').setAttribute('aria-valuenow',progress);
 if(redraw)draw();
}
const observer=new ResizeObserver(draw);observer.observe(svg);setProgress(initialPages);
return { setProgress, destroy: () => observer.disconnect() };
}

/* مقاس ملفها: بطاقة 710 + حاشية 13 من كل جهة */
const DESIGN_WIDTH = 736;
/* يُقصّ البياض حول الرسم (بإحداثيات الملف) دون تغيير شكله */
const CROP = { x: 82, y: 20, width: 566 };

export const QuranCompletion3D: React.FC<{ completedPages: number; className?: string }> = ({ completedPages, className }) => {
  const frame = useRef(null);
  const host = useRef(null);
  const api = useRef(null);
  useEffect(() => {
    const root = host.current;
    root.innerHTML = `<style>${CSS}</style>${MARKUP}`;
    api.current = mount(root, completedPages);
    // يترسم دائمًا بمقاس الملف ثم يصغَّر كقطعة واحدة حتى لا يتغير شكله
    const fit = () => {
      const s = frame.current.clientWidth / CROP.width;
      root.style.transform = `scale(${s}) translate(${-CROP.x}px, ${-CROP.y}px)`;
      const legends = root.querySelector('.legends');
      frame.current.style.height = `${(legends.offsetTop + legends.offsetHeight + 12 - CROP.y) * s}px`;
    };
    const observer = new ResizeObserver(fit);
    observer.observe(frame.current);
    observer.observe(root);
    fit();
    return () => { observer.disconnect(); api.current.destroy(); root.innerHTML = ''; };
  }, []);
  useEffect(() => { api.current?.setProgress(completedPages); }, [completedPages]);
  return (
    <div className={className} data-zoom-skip="" style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', background: '#fff', borderRadius: 12 }}>
    <div ref={frame} style={{ position: 'relative', overflow: 'hidden', width: '100%' }}>
      <div id="quran-completion-white-gradient" dir="rtl" ref={host}
        style={{ position: 'absolute', top: 0, left: 0, width: DESIGN_WIDTH, transformOrigin: '0 0' }} />
    </div>
    </div>
  );
};
