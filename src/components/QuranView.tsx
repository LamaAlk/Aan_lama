import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { ChevronRight, ChevronLeft, RotateCcw, Maximize2, Bookmark, BookmarkCheck, Plus, Loader2, Heart, ZoomIn, ZoomOut, Hand, BookOpenCheck } from 'lucide-react';
import { useTasmee, type TasmeeWord, type WordState } from '../utils/useTasmee';
import { TasmeeReportCard } from './TasmeeReport';
import { spreadReading, surahEndPage, withQuranReading } from '../utils/quranLog';
import {
  VerseItem,
  SURAHS_META,
  fetchQuranPage,
  getSurahForPage,
  getJuzForPage,
} from '../utils/quranData';
import { AppState } from '../types';
import { SvgAyahRosette } from './SvgEffects';
import { PageRail } from './PageRail';
import { MushafPlanRail } from './MushafPlanRail';
import { loadQuranText, verseIndex } from '../utils/mushafSearch';

const ARABIC_INDIC = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
const toArIndic = (num: number): string =>
  String(num)
    .split('')
    .map((ch) => (ch >= '0' && ch <= '9' ? ARABIC_INDIC[Number(ch)] : ch))
    .join('');


/** Preserve the 604-page Madani line map; never fabricate missing words or line positions. */
type MushafLineWord={word:NonNullable<VerseItem['words']>[number];verse:VerseItem;label:string};
function getMushafRows(page:number,verses:VerseItem[]){
  const count=page<=2?8:15;
  const lines=new Map<number,MushafLineWord[]>();
  for(const verse of verses){
    if(!verse.words?.length)return null;
    const pageWords=verse.words.filter(w=>Number(w.page_number)===page);
    if(!pageWords.length)return null;
    for(const word of pageWords){
      const line=Number(word.line_number);
      // The Madinah font draws the ayah number inside its own single ornamented circle: no mark is added.
      const label=word.char_type_name==='end'?(word.text_qpc_hafs||toArIndic(verse.verse_number)):word.text_qpc_hafs||word.text_uthmani||word.text||'';
      if(!Number.isInteger(line)||line<1||line>count||!label||/[\uE000-\uF8FF]/.test(label))return null;
      const list=lines.get(line)||[];list.push({word,verse,label});lines.set(line,list);
    }
  }
  if(!lines.size)return null;
  const rows:Array<{line:number;words?:MushafLineWord[];heading?:number;bismillah?:boolean}>=[];
  for(let line=1;line<=count;line++){
    const words=lines.get(line);
    if(words){rows.push({line,words});continue;}
    let next=line+1;while(next<=count&&!lines.has(next))next++;
    if(next<=count){
      const first=lines.get(next)![0];
      const chapter=Number(first.verse.verse_key.split(':')[0]);
      if(first.verse.verse_number!==1||Number(first.word.position)!==1||next-line>2)return null;
      const bismillah=chapter!==1&&chapter!==9&&next===line+1;
      rows.push({line,heading:chapter,bismillah});
    }else{
      if(line!==count||!lines.get(line-1)?.length)return null;
      const last=lines.get(line-1)!;
      const chapter=Number(last[last.length-1].verse.verse_key.split(':')[0])+1;
      if(chapter>114)return null;
      rows.push({line,heading:chapter});
    }
  }
  return rows;
}
// key is listed so the type check accepts it on this local component in every React types version
function FittedMushafLine({children,focus}:{children:React.ReactNode;key?:React.Key;focus?:boolean|null}){
  const outer=useRef<HTMLDivElement>(null),inner=useRef<HTMLDivElement>(null);
  const [scale,setScale]=useState(1);
  React.useLayoutEffect(()=>{
    const a=outer.current,b=inner.current;if(!a||!b)return;
    const fit=()=>{const width=b.offsetWidth;if(width>0)setScale(Math.min(1,a.clientWidth/width))};
    fit();const observer=new ResizeObserver(fit);observer.observe(a);observer.observe(b);
    let alive=true;void document.fonts.ready.then(()=>{if(alive)fit()});
    return()=>{alive=false;observer.disconnect()};
  },[]);
  return <div className={'raqim-mushaf-line'+(focus===true?' is-focus':focus===false?' is-dim':'')} ref={outer}><div className="raqim-mushaf-line-text" ref={inner} style={{transform:'scaleX('+scale+')'}}>{children}</div></div>;
}

interface QuranViewProps {
  state: AppState;
  onUpdateState: (updater: (prev: AppState) => AppState) => void;
  isImmersive: boolean;
  onToggleImmersive: () => void;
  onAddRibbonItem: (text: string, group: string) => void;
  highlightedVerseKey?: string | null;
  onClearHighlightedVerse?: () => void;
}

export const QuranView: React.FC<QuranViewProps> = ({
  state,
  onUpdateState,
  isImmersive,
  onToggleImmersive,
  onAddRibbonItem,
  highlightedVerseKey,
  onClearHighlightedVerse,
}) => {
  const [verses, setVerses] = useState<VerseItem[]>([]);
  const [secondVerses,setSecondVerses]=useState<VerseItem[]>([]);
  const [retry,setRetry]=useState(0);
  // Lama: a double tap on a verse picks it; «إلى الآية» stretches the pick; then نسخ or إضافة إلى محفوظ
  const [ayahPick,setAyahPick]=useState<{surah:number;from:number;to:number;x:number;y:number}|null>(null);
  const [savedNotice,setSavedNotice]=useState('');
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [curTimer, setCurTimer] = useState<number>(0);
  const [selectedText, setSelectedText] = useState<string>('');
  const [ribbonPos, setRibbonPos] = useState<{ x: number; y: number } | null>(null);
  const [showRibbonModal, setShowRibbonModal] = useState<boolean>(false);
  const [ribbonCategory, setRibbonCategory] = useState<string>('أوراد الصباح');
  const [customGroup, setCustomGroup] = useState<string>('');
  /** read: the Mushaf as is · finger: words appear under the finger · voice: words appear once said (تسميع) */
  const [mode,setMode]=useState<'read'|'finger'|'voice'>('read');
  const [zoom,setZoom]=useState(()=>{try{const z=Number(localStorage.getItem('raqim.mushaf.zoom'));return z>=.6&&z<=3?z:1}catch{return 1}});
  const [surahMenu,setSurahMenu]=useState<{number:number;x:number;y:number}|null>(null);
  const [showReport,setShowReport]=useState(false);
  const [goTo,setGoTo]=useState('');

  const containerRef = useRef<HTMLDivElement | null>(null);
  const curTimerRef = useRef<number>(0);

  const page = Math.max(1,Math.min(603,Math.floor((Math.max(1,state.page)-1)/2)*2+1));
  const secondPage=page+1;
  /** Lama's finger tracking: where the finger is, in the spread's reading order (index into spreadWords) */
  const [fingerAt,setFingerAt]=useState(-1);
  useEffect(()=>setFingerAt(-1),[page]);
  const favoriteSurahs=state.favoriteSurahs||[];
  const toggleSurah=(number:number)=>onUpdateState(prev=>({...prev,favoriteSurahs:(prev.favoriteSurahs||[]).includes(number)?(prev.favoriteSurahs||[]).filter(n=>n!==number):[...(prev.favoriteSurahs||[]),number]}));
  const surah = getSurahForPage(page);
  const juz = getJuzForPage(page);
  const isBookmarked = state.savedBookmark === state.page;
  const isDark = state.theme === 'dark';

  useEffect(() => {
    curTimerRef.current = curTimer;
  }, [curTimer]);

  useEffect(() => {
    const interval = setInterval(() => {
      setCurTimer((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  /** Time on the open spread: the first page counts after enough time, the second once you have stayed long enough
   *  to have moved on to it. The surahs come from the page numbers. */
  const logSpread = useCallback((anyPage: number, duration: number) => {
    const first = Math.max(1, Math.min(603, Math.floor((Math.max(1, anyPage) - 1) / 2) * 2 + 1));
    const reading = spreadReading(first, first + 1, duration);
    if (reading) onUpdateState(prev => withQuranReading(prev, reading));
  }, [onUpdateState]);

  const savePageLogRef = useRef(logSpread);
  useEffect(() => {
    savePageLogRef.current = logSpread;
  }, [logSpread]);

  useEffect(() => {
    const activePage = state.page;
    return () => {
      const elapsed = curTimerRef.current;
      if (elapsed >= 5) {
        curTimerRef.current = 0;
        savePageLogRef.current(activePage, elapsed);
      }
    };
  }, [state.page]);

  const formatTimer = (sec: number) => {
    const hours = Math.floor(sec / 3600);
    const minutes = Math.floor((sec % 3600) / 60);
    const seconds = sec % 60;
    const pad = (n: number) => n.toString().padStart(2, '0');
    return hours > 0 ? `${pad(hours)}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
  };

  useEffect(() => {
    let isCurrent = true;
    setLoading(true);
    setError(null);

    Promise.all([fetchQuranPage(page),fetchQuranPage(secondPage)])
      .then(([data,second]) => {
        if (isCurrent) {
          setVerses(data);
          setSecondVerses(second);
          setLoading(false);
          if (containerRef.current) {
            containerRef.current.scrollTop = 0;
          }
        }
      })
      .catch(() => {
        if (isCurrent) {
          setError('تعذر تحميل الصفحة');
          setLoading(false);
        }
      });

    return () => {
      isCurrent = false;
    };
  }, [page,secondPage,retry]);

  // Smoothly scroll highlighted Ayah into view when navigated from an Ayah card
  useEffect(() => {
    if (!highlightedVerseKey || loading || verses.length === 0) return;
    const timer = window.setTimeout(() => {
      const targetEl = containerRef.current?.querySelector<HTMLElement>(
        `[data-verse-key="${highlightedVerseKey}"]`
      );
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 120);
    return () => window.clearTimeout(timer);
  }, [highlightedVerseKey, loading, verses, secondVerses]);

  const handlePageChange = (newPage: number) => {
    if (newPage === state.page) return;

    const elapsed=curTimerRef.current;
    curTimerRef.current=0;
    logSpread(state.page,elapsed);
    setCurTimer(0);
    setSelectedText('');
    setRibbonPos(null);
    onClearHighlightedVerse?.();

    onUpdateState((prev) => ({
      ...prev,
      page: Math.max(1,Math.min(604,newPage)),
    }));
  };

  const toggleBookmark = () => {
    onUpdateState((prev) => ({
      ...prev,
      savedBookmark: prev.savedBookmark === state.page ? undefined : state.page,
    }));
  };

  const handleSelection = (e: React.MouseEvent | React.TouchEvent) => {
    const sel = window.getSelection();
    const text = sel?.toString().trim();
    if (text && text.length > 2) {
      setSelectedText(text);
      let clientX = window.innerWidth / 2;
      let clientY = window.innerHeight / 2;
      if ('clientX' in e) {
        clientX = e.clientX;
        clientY = e.clientY;
      }
      setRibbonPos({
        x: Math.min(Math.max(clientX, 80), window.innerWidth - 80),
        y: Math.max(clientY - 50, 80),
      });
    } else if (!showRibbonModal) {
      setSelectedText('');
      setRibbonPos(null);
    }
  };

  // the two pages' Madinah lines, and their words in reading order
  const rowsFirst=useMemo(()=>getMushafRows(page,verses),[page,verses]);
  const rowsSecond=useMemo(()=>getMushafRows(secondPage,secondVerses),[secondPage,secondVerses]);
  const wordKey=(sheetPage:number,verse:VerseItem,position:number|string)=>sheetPage+':'+verse.verse_key+':'+position;
  const spreadWords=useMemo<TasmeeWord[]>(()=>{
    const list:TasmeeWord[]=[];
    for(const [sheetPage,rows] of [[page,rowsFirst],[secondPage,rowsSecond]] as const){
      for(const row of rows||[])for(const {word,verse,label} of row.words||[]){
        if(word.char_type_name==='end')continue;
        list.push({key:wordKey(sheetPage,verse,word.position),text:word.text_uthmani||label,surah:Number(verse.verse_key.split(':')[0]),ayah:verse.verse_number,position:Number(word.position),page:sheetPage});
      }
    }
    return list;
  },[page,secondPage,rowsFirst,rowsSecond]);
  const wordIndex=useMemo(()=>new Map(spreadWords.map((w,i)=>[w.key,i])),[spreadWords]);
  const modesAvailable=!!rowsFirst&&!!rowsSecond;
  const tasmee=useTasmee(spreadWords);

  // a new spread starts hidden again
  useEffect(()=>{fingerFrontier.current=null;tasmee.reset();setShowReport(false)},[page]); // eslint-disable-line react-hooks/exhaustive-deps

  const wordClass=(key:string)=>{
    if(mode==='finger'){
      // Lama: the words light grey (the ayah markers and surah names stay black); only the tapped word black;
      // what was passed green #165645
      const i=wordIndex.get(key);if(i==null||fingerAt<0)return 'raqim-word f-ahead';
      if(i===fingerAt)return 'raqim-word f-now';
      return i>fingerAt?'raqim-word f-ahead':'raqim-word f-read';
    }
    if(mode==='voice'){const st:WordState=tasmee.states[key]??'hidden';return 'raqim-word is-'+st;}
    return '';
  };

  /** «التحديد بالنقر»: a tap on a letter marks its word — exactly the word under the tap, nothing around it,
   *  and nothing follows the mouse. */
  const fingerFrontier=useRef<number|null>(null);
  const tapWord=(e:React.PointerEvent)=>{
    const key=(e.target as HTMLElement).closest<HTMLElement>('[data-wkey]')?.dataset.wkey;
    const index=key!=null?wordIndex.get(key):undefined;
    if(index==null)return;
    fingerFrontier.current=index;
    setFingerAt(index);
  };
  const fingerHandlers=mode==='finger'?{onPointerDown:tapWord}:{};
  /** For whoever can't move a finger over the page: start at the page's first word, then step word by word —
   *  with → (or Space), the wheel of the mouse, or the quiet arrows under the Quran. At the end of the spread
   *  it turns the page and goes on from its first word. */
  const currentWordKey=mode==='finger'&&fingerAt>=0?spreadWords[fingerAt]?.key??null:null;
  const continueOnNextSpread=useRef(false);
  const stepWord=(d:number)=>{
    if(mode!=='finger'||!spreadWords.length)return;
    if(fingerAt<0){setFingerAt(0);return}
    const next=fingerAt+d;
    if(next>=spreadWords.length){const to=(secondPage??page)+1;if(to<=604){continueOnNextSpread.current=true;handlePageChange(to)}return}
    if(next<0)return;
    setFingerAt(next);
  };
  useEffect(()=>{if(continueOnNextSpread.current&&spreadWords.length){continueOnNextSpread.current=false;setFingerAt(0)}},[spreadWords]);
  const stepRef=useRef(stepWord);stepRef.current=stepWord;
  useEffect(()=>{
    if(mode!=='finger')return;
    const key=(e:KeyboardEvent)=>{
      const t=e.target as HTMLElement|null;if(t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA'||t.isContentEditable))return;
      if(e.key==='ArrowRight'||e.key===' '||e.key==='PageDown'||e.key==='Enter'){e.preventDefault();stepRef.current(1)}
      else if(e.key==='ArrowLeft'||e.key==='Backspace'||e.key==='PageUp'){e.preventDefault();stepRef.current(-1)}
    };
    let acc=0;
    const wheel=(e:WheelEvent)=>{e.preventDefault();acc+=e.deltaY||e.deltaX;while(Math.abs(acc)>=45){stepRef.current(acc>0?1:-1);acc-=Math.sign(acc)*45}};
    const view=containerRef.current;
    window.addEventListener('keydown',key);
    view?.addEventListener('wheel',wheel,{passive:false});
    return()=>{window.removeEventListener('keydown',key);view?.removeEventListener('wheel',wheel)};
  },[mode]);
  // beside it, in the side indicators: how much of the page, then of the surah, has been read
  const fingerReading=useMemo(()=>{
    if(mode!=='finger'||fingerAt<0||!spreadWords[fingerAt])return null;
    const w=spreadWords[fingerAt];
    const onPage=spreadWords.map((x,i)=>[x,i] as const).filter(([x])=>x.page===w.page);
    const pageDone=onPage.filter(([,i])=>i<=fingerAt).length/Math.max(1,onPage.length);
    const meta=SURAHS_META.find(m=>m.number===w.surah);
    if(!meta)return null;
    const first=meta.startPage,last=surahEndPage(meta.number);
    const ofSurah=onPage.filter(([x])=>x.surah===w.surah);
    const frac=ofSurah.filter(([,i])=>i<=fingerAt).length/Math.max(1,ofSurah.length);
    const surahDone=Math.min(1,((w.page-first)+frac)/Math.max(1,last-first+1));
    return {page:pageDone,pageNumber:w.page,surah:surahDone,surahName:'سورة '+meta.name};
  },[mode,fingerAt,spreadWords]);

  // the voice recitation's report is kept as a reading of the pages reached
  const reportSaved=useRef<object|null>(null);
  useEffect(()=>{
    const r=tasmee.report;
    if(!r||reportSaved.current===r)return;
    reportSaved.current=r;
    setShowReport(true);
    const reached=spreadWords.filter(w=>{const st=tasmee.states[w.key];return st==='shown'||st==='helped'});
    if(!reached.length)return;
    const toPage=Math.max(...reached.map(w=>w.page));
    onUpdateState(prev=>withQuranReading(prev,{fromPage:page,toPage,seconds:r.seconds,source:'voice',details:'تسميع · الحفظ '+r.memorization+'٪ · الانسيابية '+r.fluency+'٪'}));
    curTimerRef.current=0;setCurTimer(0);
  },[tasmee.report]); // eslint-disable-line react-hooks/exhaustive-deps

  const changeZoom=(z:number)=>{const next=Math.round(Math.max(.6,Math.min(3,z))*100)/100;setZoom(next);try{localStorage.setItem('raqim.mushaf.zoom',String(next))}catch{/* private mode */}};
  useEffect(()=>{
    const el=containerRef.current;if(!el)return;
    const wheel=(e:WheelEvent)=>{if(!e.ctrlKey&&!e.metaKey)return;e.preventDefault();setZoom(z=>{const next=Math.round(Math.max(.6,Math.min(3,z*(e.deltaY<0?1.1:1/1.1)))*100)/100;try{localStorage.setItem('raqim.mushaf.zoom',String(next))}catch{/* private mode */}return next})};
    el.addEventListener('wheel',wheel,{passive:false});
    return()=>el.removeEventListener('wheel',wheel);
  },[loading]);

  const flash=(text:string)=>{setSavedNotice(text);window.setTimeout(()=>setSavedNotice(old=>old===text?'':old),4000)};
  const inPick=(key:string)=>{if(!ayahPick)return false;const [sn,an]=key.split(':').map(Number);return sn===ayahPick.surah&&an>=ayahPick.from&&an<=ayahPick.to};
  const pickVerseAt=(e:React.MouseEvent)=>{
    if(mode==='finger')return;
    const key=(e.target as HTMLElement).closest<HTMLElement>('[data-verse-key]')?.dataset.verseKey;if(!key)return;
    const [sn,an]=key.split(':').map(Number);
    window.getSelection()?.removeAllRanges();
    setSelectedText('');setRibbonPos(null);
    setAyahPick({surah:sn,from:an,to:an,x:Math.min(e.clientX,window.innerWidth-300),y:Math.min(e.clientY+12,window.innerHeight-170)});
  };
  const pickedVerses=async()=>{
    if(!ayahPick)return [] as Array<{n:number;text:string}>;
    const text=await loadQuranText();
    return Array.from({length:ayahPick.to-ayahPick.from+1},(_,i)=>{const n=ayahPick.from+i;return {n,text:text[verseIndex(ayahPick.surah,n)]||''}});
  };
  const copyPick=async()=>{
    if(!ayahPick)return;const meta=SURAHS_META.find(m=>m.number===ayahPick.surah);
    const list=await pickedVerses();
    const body=list.map(v=>v.text+' ﴿'+toArIndic(v.n)+'﴾').join(' ');
    try{await navigator.clipboard.writeText(body+'\n['+(meta?.name||'')+' '+toArIndic(ayahPick.from)+(ayahPick.to>ayahPick.from?'–'+toArIndic(ayahPick.to):'')+']');flash('نُسخت الآيات')}catch{flash('تعذّر النسخ')}
    setAyahPick(null);
  };
  const savePick=async()=>{
    if(!ayahPick)return;const meta=SURAHS_META.find(m=>m.number===ayahPick.surah);if(!meta)return;
    const list=await pickedVerses();const surah=ayahPick.surah;
    onUpdateState(prev=>{
      const old=prev.customLibraryVerses||[];const existing=new Set(old.map(v=>v.id));
      const added=list.filter(v=>!existing.has('quran-saved-'+surah+':'+v.n)).map(v=>({id:'quran-saved-'+surah+':'+v.n,groupNumber:99,groupLabel:'آياتي المحفوظة',text:v.text,surahRef:meta.name+': '+v.n,surahNumber:surah,ayahNumber:v.n,surahName:meta.name}));
      return {...prev,customLibraryVerses:[...added,...old],libraryFavoriteIds:[...new Set([...(prev.libraryFavoriteIds||[]),...list.map(v=>'quran-saved-'+surah+':'+v.n)])]};
    });
    flash('أُضيفت '+toArIndic(list.length)+' آية إلى محفوظ — المحفوظات في «البحث من القرآن»');
    setAyahPick(null);
  };
  const logSurah=(number:number)=>{
    const meta=SURAHS_META.find(m=>m.number===number);if(!meta)return;
    onUpdateState(prev=>withQuranReading(prev,{fromPage:meta.startPage,toPage:surahEndPage(number),seconds:0,source:'manual',title:'سورة '+meta.name,details:'سورة '+meta.name+' كاملة'}));
    setSurahMenu(null);flash('سُجّلت قراءة سورة '+meta.name+' اليوم');
  };

  const handleConfirmAddRibbon = () => {
    const groupName = customGroup.trim() || ribbonCategory;
    if (selectedText) {
      onAddRibbonItem(selectedText, groupName);
      setShowRibbonModal(false);
      setSelectedText('');
      setCustomGroup('');
    }
  };

  return (
    <div className="relative flex flex-row w-full h-full overflow-hidden bg-[#F6F4EF] dark:bg-[#141311] text-[#1A1917] dark:text-[#F3EFE7] transition-colors">
      {/* Text Selection Tooltip (contextual only on text highlight) */}
      {selectedText && ribbonPos && (
        <button
          id="ribbon-menu"
          onClick={() => {
            setShowRibbonModal(true);
            setRibbonPos(null);
          }}
          style={{
            top: `${ribbonPos.y}px`,
            left: `${ribbonPos.x}px`,
            transform: 'translate(-50%, -100%)',
          }}
          className="fixed z-50 bg-[#1A1917] dark:bg-[#C5A572] text-[#FAF9F6] dark:text-[#141311] px-3.5 py-2 rounded-lg flex items-center gap-1.5 text-xs font-alexandria font-medium cursor-pointer shadow-lg"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>حفظ</span>
        </button>
      )}

      {/* Aan_lama: the plans strip on the right («أدرج خطة» and its two rings) */}
      {!isImmersive&&<MushafPlanRail state={state} onUpdateState={onUpdateState} onOpenPage={handlePageChange} compact reading={fingerReading}/>}
      {/* Madinah Mushaf Reading Sheet (مصحف المدينة النبوية) */}
      <div className="raqim-mushaf-reader flex-1 min-w-0 w-full min-h-0 flex flex-col">
        <div ref={containerRef} id="qView" onDoubleClick={pickVerseAt} className={'raqim-mushaf-viewport relative flex-1 min-h-0 overflow-auto'} onMouseUp={mode!=='read'?undefined:handleSelection} onTouchEnd={mode!=='read'?undefined:handleSelection}>
          {loading?<div className="grid place-items-center py-20"><Loader2 className="animate-spin"/></div>:error?<div className="text-center py-10"><p>{error}</p><button type="button" onClick={()=>setRetry(n=>n+1)} className="border rounded px-3 py-1 mt-2">إعادة المحاولة</button></div>:
          <div className="raqim-quran-spread" style={zoom!==1?{width:zoom*100+'%',height:zoom*100+'%',margin:zoom<1?'0 auto':undefined}:undefined}>
            {[{number:page,items:verses},{number:secondPage,items:secondVerses}].map(sheet=>{
              const meta=getSurahForPage(sheet.number);
              const rows=sheet.number===page?rowsFirst:rowsSecond;
              const segments:Array<{surahNum:number;startsSurah:boolean;items:VerseItem[]}>= [];
              sheet.items.forEach(v=>{const number=Number(v.verse_key.split(':')[0]);const last=segments[segments.length-1];if(last?.surahNum===number)last.items.push(v);else segments.push({surahNum:number,startsSurah:v.verse_number===1,items:[v]})});
              return <article key={sheet.number} className={"mushaf-madinah-frame raqim-mushaf-sheet min-w-0 flex flex-col "+(rows?"raqim-mushaf-exact":"raqim-mushaf-fallback")} aria-label={'صفحة '+sheet.number}>
                <header className="raqim-mushaf-pagehead flex items-center justify-between gap-1 text-xs font-quran shrink-0">
                  <span>الجزء {toArIndic(getJuzForPage(sheet.number))}</span>
                  <button type="button" className="flex items-center gap-1" aria-pressed={favoriteSurahs.includes(meta.number)} aria-label={'حفظ سورة '+meta.name+' في المفضلة'} onClick={()=>toggleSurah(meta.number)}>سورة {meta.name}<Heart size={14} fill={favoriteSurahs.includes(meta.number)?'currentColor':'none'}/></button>
                </header>
                {rows?<div {...fingerHandlers} className={'raqim-mushaf-lines '+(sheet.number<=2?'raqim-mushaf-opening ':'')+(mode==='finger'?'raqim-finger':'')} style={{gridTemplateRows:'repeat('+rows.length+',minmax(0,1fr))'}}>
                  {rows.map(row=>row.words?<FittedMushafLine key={row.line} focus={currentWordKey?row.words.some(({word,verse})=>word.char_type_name!=='end'&&wordKey(sheet.number,verse,word.position)===currentWordKey):null}>{row.words.map(({word,verse,label},i)=><span key={verse.verse_key+'-'+word.position+'-'+i} data-verse-key={verse.verse_key} data-wkey={word.char_type_name==='end'?undefined:wordKey(sheet.number,verse,word.position)} className={(word.char_type_name==='end'?'':wordClass(wordKey(sheet.number,verse,word.position))+' ')+(inPick(verse.verse_key)?'raqim-ayah-pick ':highlightedVerseKey===verse.verse_key?'raqim-ayah-found ':'')}>{word.char_type_name==='end'?<span className="raqim-mushaf-verse-no">{toArIndic(verse.verse_number)}</span>:label}{' '}</span>)}</FittedMushafLine>:<div key={row.line} className="raqim-mushaf-heading">{row.bismillah?'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ':<button type="button" aria-haspopup="menu" onClick={e=>setSurahMenu({number:row.heading!,x:e.clientX,y:e.clientY})}>سورة {SURAHS_META.find(m=>m.number===row.heading)?.name}</button>}</div>)}
                </div>:<div className="flex-1 space-y-2 select-text"><p className="text-[10px] text-neutral-500 text-center">عرض نص الصفحة — بيانات الأسطر الأصلية غير متاحة</p>{segments.map(seg=>{
                  const surahMeta=SURAHS_META.find(m=>m.number===seg.surahNum)||meta;
                  return <section key={seg.surahNum} className="space-y-2">
                    {seg.startsSurah&&<><button type="button" className="relative w-full block" aria-haspopup="menu" aria-label={'سورة '+surahMeta.name+': تسجيل القراءة أو المفضلة'} onClick={e=>setSurahMenu({number:seg.surahNum,x:e.clientX,y:e.clientY})}><span className="block text-center font-quran text-lg font-medium py-1">سورة {surahMeta.name}</span><Heart size={14} fill={favoriteSurahs.includes(seg.surahNum)?'currentColor':'none'} className="absolute top-1 left-1"/></button>{seg.surahNum!==1&&seg.surahNum!==9&&<div className="font-quran text-center text-xl leading-loose">بِسۡمِ ٱللَّهِ ٱلرَّحۡمَـٰنِ ٱلرَّحِيمِ</div>}</>}
                    <div className="mushaf-madinah-body">{seg.items.map(verse=><span key={verse.id} data-verse-key={verse.verse_key} className={inPick(verse.verse_key)?'raqim-ayah-pick ':highlightedVerseKey===verse.verse_key?'raqim-ayah-found ':''}>
                      {verse.text_uthmani}{' '}<SvgAyahRosette verseNumber={verse.verse_number} size={23} color={isDark?'#ddd':'#555'} badgeBg={isDark?'#222':'#fff'}/>{' '}
                    </span>)}</div>
                  </section>
                })}</div>}
                <footer className="raqim-mushaf-pagenum text-center font-quran text-xs shrink-0">{toArIndic(sheet.number)}</footer>
              </article>
            })}
          </div>}
        </div>
        {ayahPick&&(()=>{const meta=SURAHS_META.find(m=>m.number===ayahPick.surah);return <>
          <div className="fixed inset-0 z-40" onClick={()=>setAyahPick(null)} aria-hidden="true"/>
          <div dir="rtl" role="dialog" aria-label="تحديد الآية" className="fixed z-50 w-[280px] rounded-2xl bg-white dark:bg-[#1F1F1F] shadow-[0_18px_40px_-16px_rgba(0,0,0,0.45)] p-3 space-y-2 text-xs" style={{left:Math.max(8,ayahPick.x),top:Math.max(8,ayahPick.y)}}>
            <div className="font-bold">سورة {meta?.name} · الآية {toArIndic(ayahPick.from)}</div>
            <label className="flex items-center gap-2">
              <span>إلى الآية</span>
              <input type="number" inputMode="numeric" min={ayahPick.from} max={meta?.versesCount} value={ayahPick.to} autoFocus
                onChange={e=>{const n=Math.floor(Number(e.target.value));if(!meta)return;setAyahPick(p=>p&&{...p,to:Math.min(meta.versesCount,Math.max(p.from,n||p.from))})}}
                className="w-16 rounded-full bg-[#F1F1F1] dark:bg-[#2C2C2C] px-2 py-1 text-center focus:outline-none" aria-label="رقم الآية الأخيرة"/>
              <span className="text-[#8A8A8A]">من {toArIndic(meta?.versesCount||0)}</span>
            </label>
            <div className="flex gap-1.5">
              <button type="button" onClick={()=>void copyPick()} className="flex-1 rounded-full bg-[#F1F1F1] dark:bg-[#2C2C2C] py-1.5 font-bold">نسخ</button>
              <button type="button" onClick={()=>void savePick()} className="flex-1 rounded-full bg-[#165645] text-white py-1.5 font-bold">إضافة إلى محفوظ</button>
            </div>
          </div>
        </>})()}
        {savedNotice&&<div role="status" className="fixed z-50 bottom-16 left-1/2 -translate-x-1/2 rounded-full bg-[#1A1A1A] text-white px-4 py-1.5 text-xs shadow-lg">{savedNotice}</div>}
        {/* Lama: page navigation under the spread — arrows right and left, scroll dots, and a box for a page number or a surah's name */}
        <nav aria-label="التنقل بين الصفحات" dir="rtl" className="raqim-m1441-nav shrink-0 flex items-center justify-center gap-3 py-1.5 bg-white dark:bg-[#151515]">
          <button type="button" aria-label="الصفحتان السابقتان" title="السابق" disabled={page<=1} onClick={()=>handlePageChange(page-2)} className="w-8 h-8 rounded-full border flex items-center justify-center disabled:opacity-30"><ChevronRight size={18}/></button>
          <div className="flex items-center gap-1.5" role="group" aria-label="مواضع قريبة">
            {Array.from({length:9},(_,i)=>page+(i-4)*2).filter(n=>n>=1&&n<=603).map(n=>
              <button key={n} type="button" aria-label={'صفحة '+n} aria-current={n===page?'page':undefined} title={'ص '+toArIndic(n)+'–'+toArIndic(n+1)} onClick={()=>handlePageChange(n)}
                className={'rounded-full transition-all '+(n===page?'w-3 h-3 bg-[#165645]':'w-2 h-2 bg-[#C9C9C9] hover:bg-[#8A8A8A]')}/>)}
          </div>
          <button type="button" aria-label="الصفحتان التاليتان" title="التالي" disabled={page>=603} onClick={()=>handlePageChange(page+2)} className="w-8 h-8 rounded-full border flex items-center justify-center disabled:opacity-30"><ChevronLeft size={18}/></button>
          {/* «التحديد بالنقر» — an icon only */}
          <button type="button" aria-pressed={mode==='finger'} title={mode==='finger'?'إيقاف التحديد بالنقر':'التحديد بالنقر'} aria-label="التحديد بالنقر"
            disabled={!modesAvailable} onClick={()=>{fingerFrontier.current=null;setFingerAt(-1);setMode(m=>m==='finger'?'read':'finger')}}
            className={'w-8 h-8 rounded-full flex items-center justify-center disabled:opacity-30 '+(mode==='finger'?'bg-[#165645] text-white':'border')}><Hand size={15}/></button>
          {mode==='finger'&&<>
            <button type="button" title="ابدئي من أول كلمة في الصفحة" aria-label="ابدئي من أول كلمة في الصفحة" onClick={()=>{fingerFrontier.current=null;setFingerAt(0)}} className="w-8 h-8 rounded-full border flex items-center justify-center"><RotateCcw size={13}/></button>
            {/* the quiet wheel: no press shows, the reading just rolls on */}
            <span className="raqim-word-wheel inline-flex items-center rounded-full border overflow-hidden" aria-label="التنقل كلمة كلمة">
              <button type="button" aria-label="الكلمة التالية" onClick={()=>stepWord(1)} className="w-10 h-8 flex items-center justify-center"><ChevronRight size={17}/></button>
              <button type="button" aria-label="الكلمة السابقة" onClick={()=>stepWord(-1)} className="w-8 h-8 flex items-center justify-center"><ChevronLeft size={15} className="opacity-40"/></button>
            </span>
          </>}
          <form className="flex items-center gap-1" onSubmit={e=>{e.preventDefault();const v=goTo.trim().replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));if(!v)return;
            const n=Number(v);if(Number.isInteger(n)&&n>=1&&n<=604){handlePageChange(n);setGoTo('');return}
            const plain=(x:string)=>x.replace(/^سورة\s*/,'').replace(/[ًٌٍَُِّْ]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').trim();
            const m=SURAHS_META.find(x=>plain(x.name)===plain(v))||SURAHS_META.find(x=>plain(x.name).startsWith(plain(v)));
            if(m){handlePageChange(m.startPage);setGoTo('')}else flash('ما لقيت صفحة أو سورة بهذا الاسم')}}>
            <input list="raqim-surah-names" value={goTo} onChange={e=>setGoTo(e.target.value)} placeholder="رقم الصفحة أو اسم السورة" aria-label="رقم الصفحة أو اسم السورة" className="w-44 rounded-full border px-3 py-1 text-xs bg-transparent"/>
            <datalist id="raqim-surah-names">{SURAHS_META.map(m=><option key={m.number} value={m.name}/>)}</datalist>
            <button type="submit" className="rounded-full bg-[#165645] text-white text-xs px-3 py-1">انتقال</button>
          </form>
        </nav>
      </div>

      {isImmersive&&<button type="button" onClick={onToggleImmersive} aria-label="إظهار الأدوات" title="إظهار الأدوات" className="absolute z-30 top-1 left-1 rounded-full p-2 bg-white/90 text-black border border-neutral-200 dark:bg-neutral-900 dark:text-white"><Maximize2 size={14}/></button>}
      {/* Left Vertical Quran Control Rail (30px width) */}
      {!isImmersive && (
        <PageRail label="أدوات المصحف" className="py-1.5 px-0.5">
          {/* Top: Surah/Juz indicator + Bookmark + Fullscreen */}
          <div className="flex flex-col items-center gap-1">
            <div
              data-tip={`سورة ${surah.name} · الجزء ${juz}`}
              data-tip-pos="right"
              className="w-6 py-1 rounded bg-[#EFECE5] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#2C2A26] text-center text-[8px] font-alexandria font-bold text-[#1A1917] dark:text-[#F3EFE7] leading-none"
            >
              {juz}
            </div>

            <button
              type="button"
              onClick={toggleBookmark}
              data-tip={isBookmarked ? 'إزالة العلامة' : 'حفظ علامة الصفحة'}
              data-tip-pos="right"
              aria-label="علامة"
              className={`w-6 h-6 rounded-md border flex items-center justify-center cursor-pointer transition-colors ${
                isBookmarked
                  ? 'bg-[#964112] dark:bg-[#C5A572] text-[#FAF9F6] dark:text-[#141311] border-transparent'
                  : 'bg-[#FFFFFF] dark:bg-[#24211D] text-[#5E584F] dark:text-[#A59D90] hover:text-[#1A1917] dark:hover:text-[#F3EFE7] border-[#E5E1D8] dark:border-[#2C2A26]'
              }`}
            >
              {isBookmarked ? <BookmarkCheck className="w-3 h-3" /> : <Bookmark className="w-3 h-3" />}
            </button>

            <button
              type="button"
              onClick={onToggleImmersive}
              data-tip="ملء الشاشة"
              data-tip-pos="right"
              aria-label="ملء الشاشة"
              className="w-6 h-6 rounded-md border border-[#E5E1D8] dark:border-[#2C2A26] bg-[#FFFFFF] dark:bg-[#24211D] text-[#5E584F] dark:text-[#A59D90] hover:text-[#1A1917] dark:hover:text-[#F3EFE7] flex items-center justify-center cursor-pointer"
            >
              <Maximize2 className="w-3 h-3" />
            </button>
            <button type="button" onClick={()=>changeZoom(zoom+.2)} disabled={zoom>=3} data-tip="تكبير" data-tip-pos="right" aria-label="تكبير الصفحة"
              className="w-6 h-6 rounded-md border border-[#E5E1D8] dark:border-[#2C2A26] bg-[#FFFFFF] dark:bg-[#24211D] text-[#5E584F] dark:text-[#A59D90] flex items-center justify-center disabled:opacity-30"><ZoomIn className="w-3 h-3"/></button>
            <button type="button" onClick={()=>changeZoom(1)} data-tip="الحجم الأصلي" data-tip-pos="right" aria-label={'الحجم '+Math.round(zoom*100)+'٪، العودة للحجم الأصلي'}
              className="text-[7.5px] font-mono tabular-nums text-[#6E675C] dark:text-[#A59D90] leading-none">{Math.round(zoom*100)}%</button>
            <button type="button" onClick={()=>changeZoom(zoom-.2)} disabled={zoom<=.6} data-tip="تصغير" data-tip-pos="right" aria-label="تصغير الصفحة"
              className="w-6 h-6 rounded-md border border-[#E5E1D8] dark:border-[#2C2A26] bg-[#FFFFFF] dark:bg-[#24211D] text-[#5E584F] dark:text-[#A59D90] flex items-center justify-center disabled:opacity-30"><ZoomOut className="w-3 h-3"/></button>
          </div>

          {/* Center: Page Turn & Direct Page Jump */}
          <div className="flex flex-col items-center gap-0.5 py-1 px-0.5 rounded-md bg-[#EFECE5]/75 dark:bg-[#24211D]/85 border border-[#E5E1D8] dark:border-[#2C2A26]">
            <button
              type="button"
              onClick={() => handlePageChange(page - 2)}
              disabled={page <= 1}
              data-tip="الصفحة السابقة"
              data-tip-pos="right"
              aria-label="السابق"
              className="w-5 h-5 rounded bg-[#FFFFFF] dark:bg-[#191816] text-[#1A1917] dark:text-[#F3EFE7] flex items-center justify-center disabled:opacity-25 cursor-pointer"
            >
              <ChevronRight className="w-3 h-3" />
            </button>

            <input
              id="pNum"
              type="number"
              min={1}
              max={604}
              value={state.page}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => {
                const val = parseInt(e.target.value, 10);
                if (!isNaN(val)) handlePageChange(val);
              }}
              aria-label="رقم الصفحة"
              className="w-6 text-center text-[9px] font-mono font-bold tabular-nums text-[#1A1917] dark:text-[#F3EFE7] focus:outline-none bg-transparent"
            />
            <span className="text-[7.5px] font-mono text-[#6E675C] dark:text-[#A59D90] leading-none">
              604
            </span>

            <button
              type="button"
              onClick={() => handlePageChange(page + 2)}
              disabled={page >= 603}
              data-tip="الصفحة التالية"
              data-tip-pos="right"
              aria-label="التالي"
              className="w-5 h-5 rounded bg-[#FFFFFF] dark:bg-[#191816] text-[#1A1917] dark:text-[#F3EFE7] flex items-center justify-center disabled:opacity-25 cursor-pointer"
            >
              <ChevronLeft className="w-3 h-3" />
            </button>
          </div>

          {/* Bottom: Reading Timer + Reset */}
          <div className="flex flex-col items-center gap-1">
            <span className="font-mono text-[7.5px] font-semibold text-[#6E675C] dark:text-[#A59D90] tabular-nums">
              {formatTimer(curTimer)}
            </span>
            <button
              type="button"
              onClick={() => setCurTimer(0)}
              data-tip="إعادة ضبط المؤقت"
              data-tip-pos="right"
              aria-label="إعادة ضبط"
              className="w-6 h-6 rounded-md border border-[#E5E1D8] dark:border-[#2C2A26] bg-[#FFFFFF] dark:bg-[#24211D] text-[#5E584F] dark:text-[#A59D90] hover:text-[#1A1917] dark:hover:text-[#F3EFE7] flex items-center justify-center cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          </div>
        </PageRail>
      )}

      {surahMenu&&(()=>{const meta=SURAHS_META.find(m=>m.number===surahMenu.number)!;const fav=favoriteSurahs.includes(meta.number);return <>
        <div className="fixed inset-0 z-40" onClick={()=>setSurahMenu(null)}/>
        <div role="menu" aria-label={'سورة '+meta.name} className="fixed z-50 min-w-48 rounded-xl bg-[#FAF9F6] dark:bg-[#191816] border border-[#E5E1D8] dark:border-[#2C2A26] shadow-xl p-1.5 text-sm"
          style={{top:Math.min(surahMenu.y+8,window.innerHeight-120),left:Math.max(8,Math.min(surahMenu.x-96,window.innerWidth-200))}}>
          <button type="button" role="menuitem" autoFocus className="w-full text-right rounded-lg px-3 py-2 hover:bg-[#EFECE5] dark:hover:bg-[#24211D] flex items-center gap-2" onClick={()=>logSurah(meta.number)}><BookOpenCheck size={15}/> قرأتُ سورة {meta.name} اليوم</button>
          <button type="button" role="menuitem" className="w-full text-right rounded-lg px-3 py-2 hover:bg-[#EFECE5] dark:hover:bg-[#24211D] flex items-center gap-2" onClick={()=>{toggleSurah(meta.number);setSurahMenu(null)}}><Heart size={15} fill={fav?'currentColor':'none'}/> {fav?'إزالة من المفضلة':'إضافة للمفضلة'}</button>
        </div></>})()}
      {showReport&&tasmee.report&&<TasmeeReportCard report={tasmee.report} pages={'ص '+toArIndic(page)+'–'+toArIndic(secondPage)} onClose={()=>setShowReport(false)} onRetry={()=>{setShowReport(false);tasmee.start()}}/>}

      {/* Add Ribbon Modal */}
      {showRibbonModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#FAF9F6] dark:bg-[#191816] max-w-sm w-full rounded-xl p-5 border border-[#E5E1D8] dark:border-[#2C2A26] shadow-2xl text-right space-y-4">
            <h3 className="text-sm font-semibold font-alexandria text-[#1A1917] dark:text-[#F3EFE7]">حفظ في الأوراد</h3>
            <div className="p-3 bg-[#FFFFFF] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#2C2A26] rounded-lg text-xs font-quran leading-relaxed max-h-24 overflow-y-auto">
              "{selectedText}"
            </div>
            <div className="grid grid-cols-2 gap-2">
              {['أوراد الصباح', 'أوراد المساء', 'آيات مكررة', 'أدعيتي'].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setRibbonCategory(cat);
                    setCustomGroup('');
                  }}
                  className={`py-2 px-2.5 text-xs rounded-lg font-alexandria cursor-pointer transition-colors border ${
                    ribbonCategory === cat && !customGroup
                      ? 'bg-[#1A1917] dark:bg-[#C5A572] text-[#FAF9F6] dark:text-[#141311] border-transparent font-semibold'
                      : 'bg-[#FFFFFF] dark:bg-[#24211D] border-[#E5E1D8] dark:border-[#2C2A26] text-[#5E584F] dark:text-[#A59D90]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <input
              type="text"
              placeholder="مجموعة أخرى..."
              value={customGroup}
              onChange={(e) => setCustomGroup(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg bg-[#FFFFFF] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#2C2A26] focus:outline-none focus:border-[#C5A572]"
            />
            <div className="flex items-center gap-2">
              <button
                onClick={handleConfirmAddRibbon}
                className="flex-1 bg-[#1A1917] dark:bg-[#C5A572] text-[#FAF9F6] dark:text-[#141311] py-2.5 rounded-lg font-alexandria font-semibold text-xs cursor-pointer"
              >
                حفظ
              </button>
              <button
                onClick={() => setShowRibbonModal(false)}
                className="px-4 py-2.5 bg-[#FFFFFF] dark:bg-[#24211D] border border-[#E5E1D8] dark:border-[#2C2A26] text-[#5E584F] dark:text-[#A59D90] rounded-lg font-alexandria text-xs cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
