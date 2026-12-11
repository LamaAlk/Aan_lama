/**
 * «الخطط» as a leather bookmark strap lying in the gutter between the pages:
 * its loop shows above the book, the strap runs down the gutter, and its end carries a decoration
 * (Lama's red leather heart by default, or a built-in charm, or her own image, or nothing).
 * A tap says its name; pulling it up opens (or closes) the plans pages.
 */
import React from 'react';
import bandUrl from '../assets/brand/plans-strap-band.webp';
import heartUrl from '../assets/brand/plans-strap-heart.webp';
import { CharmArt, RibbonCharmId } from './RibbonCharm';

import { StrapTint, strapImgFilter, strapShadow } from './StrapLook';

/** The band's colour and shine, sized like the band picture (centred, its own width). */
const StrapBandTint: React.FC<{ src: string; colorHex?: string; glossPct?: number; heightPct: string }> = ({
  src,
  colorHex,
  glossPct,
  heightPct,
}) => {
  const [ratio, setRatio] = React.useState(67 / 424);
  React.useEffect(() => {
    const im = new Image();
    im.onload = () => im.naturalHeight && setRatio(im.naturalWidth / im.naturalHeight);
    im.src = src;
  }, [src]);
  if (!colorHex && glossPct == null) return null;
  return (
    <span className="absolute left-1/2 -translate-x-1/2 top-0 pointer-events-none" style={{ height: heightPct, aspectRatio: String(ratio) }}>
      <StrapTint src={src} colorHex={colorHex} glossPct={glossPct ?? 30} className="inset-0" />
    </span>
  );
};

/** Source artwork: 216 × 640; the band is 424 tall, the heart tag starts at 418. */
const ART_W = 216;
const ART_H = 640;
const BAND_H = 424;
const END_TOP = 418;
const HEART_H = 222;

export const PlansStrap: React.FC<{
  active: boolean;
  /** Fold the strap down to just its loop (closed book, or the book is being hovered closed). */
  closed: boolean;
  disabled?: boolean;
  charm?: RibbonCharmId;
  charmImageUrl?: string;
  /** Height of the whole strap as a share of the notebook height. */
  heightShare?: number;
  /** Her own picture for the band, and a sideways nudge (px). */
  bandImageUrl?: string;
  offsetPx?: number;
  yPx?: number;
  colorHex?: string;
  glossPct?: number;
  depthPct?: number;
  onPull: () => void;
}> = ({ active, closed, disabled, charm = 'tag', charmImageUrl, heightShare = 0.57, bandImageUrl, offsetPx = 0, yPx = 0, colorHex, glossPct, depthPct, onPull }) => {

  const pct = (n: number) => `${(n / ART_H) * 100}%`;
  // The book's scene ignores the pointer; the strap's own leather (band and end) takes the tap,
  // so the clear parts around it never block the pages.
  const hit = disabled ? 'pointer-events-none' : 'pointer-events-auto';
  return (
    <button
      type="button"
      dir="rtl"
      disabled={disabled}
      onPointerDown={e=>e.stopPropagation()}
      onClick={e=>{e.stopPropagation();if(!disabled)onPull();}}
      aria-pressed={active}
      aria-label="الخطط — اضغط لفتح أو إغلاق صفحات الخطط"
      title="الخطط"
      // On the regular pages only its head shows above the book (a marker); the strap's body and
      // its heart lie over the pages only while the plans pages are open.
      className={`notebook-plans-strap ${active ? 'is-active' : ''} ${active && !closed ? '' : 'is-tucked'} ${
        disabled ? 'pointer-events-none' : ''
      }`}
      style={{
        height: `${heightShare * 100}%`,
        aspectRatio: `${ART_W} / ${ART_H}`,
        marginLeft: offsetPx || undefined,
        marginTop: yPx || undefined,
        ...(depthPct != null ? { filter: strapShadow(depthPct, !!active) } : {}),
        // raised by Y: more of the head shows above the book, so it never looks cut off
        ['--strap-head' as string]: `${Math.max(8, 47 - yPx)}px`,
        background: 'transparent',
        border: 0,
        padding: 0,
        clipPath: active && !closed ? 'none' : `inset(0 0 calc(100% - ${Math.max(8,47-yPx)}px) 0)`,
        transition: 'clip-path 350ms ease, transform 250ms ease',
        touchAction: 'manipulation',
      }}
    >
      <img
        src={bandImageUrl || bandUrl}
        alt=""
        draggable={false}
        className={`absolute left-1/2 -translate-x-1/2 top-0 w-auto select-none ${hit}`}
        style={{ height: pct(BAND_H), filter: strapImgFilter(colorHex) }}
      />
      <StrapBandTint src={bandImageUrl || bandUrl} colorHex={colorHex} glossPct={glossPct} heightPct={pct(BAND_H)} />
      {/* where the strap bends over the top edge of the pages: a fold shadow and a lit lip */}
      {!closed && active && (
        <span
          aria-hidden="true"
          className="absolute left-1/2 -translate-x-1/2 pointer-events-none"
          style={{
            top: 47 - yPx,
            width: `${(67 / ART_W) * 100}%`,
            height: 12,
            background:
              'linear-gradient(to bottom, rgba(255,220,200,0.28) 0, rgba(255,220,200,0) 3px, rgba(30,6,4,0.38) 4px, rgba(30,6,4,0.12) 8px, transparent 12px)',
            borderRadius: 2,
          }}
        />
      )}
      {charm === 'tag' && (
        <img
          src={heartUrl}
          alt=""
          draggable={false}
          className={`absolute left-1/2 -translate-x-1/2 w-auto select-none ${hit}`}
          style={{ top: pct(END_TOP), height: pct(HEART_H) }}
        />
      )}
      {charm === 'custom' && charmImageUrl && (
        <span
          className={`absolute left-1/2 -translate-x-1/2 flex flex-col items-center ${hit}`}
          style={{ top: pct(END_TOP - 6) }}
        >
          <span className="block w-[10px] h-[10px] rounded-full border-[2px] border-[#C9A24A]" />
          <img src={charmImageUrl} alt="" draggable={false} className="w-auto object-contain -mt-[2px]" style={{ height: 'calc(var(--nb-h, 365px) * 0.15)' }} />
        </span>
      )}
      {charm !== 'tag' && charm !== 'custom' && charm !== 'none' && (
        <span
          className={`absolute left-1/2 -translate-x-1/2 flex flex-col items-center [&_svg]:w-full [&_svg]:h-auto ${hit}`}
          style={{ top: pct(END_TOP - 6), width: '58%' }}
        >
          <span className="block w-[10px] h-[10px] rounded-full border-[2px] border-[#C9A24A]" />
          <CharmArt id={charm as Exclude<RibbonCharmId, 'none' | 'custom' | 'tag'>} size={40} />
        </span>
      )}
    </button>
  );
};
