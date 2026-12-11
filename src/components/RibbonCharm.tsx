/**
 * A small decoration hung on the end of the «الخطط» leather strap.
 * Built-in charms are drawn here; «custom» uses an image the user uploaded.
 */
import React from 'react';
import heartTagUrl from '../assets/brand/plans-strap-heart.webp';

export type RibbonCharmId = 'none' | 'tag' | 'tassel' | 'star' | 'heart' | 'crescent' | 'custom';

export const RIBBON_CHARMS: Array<{ id: Exclude<RibbonCharmId, 'custom'>; label: string }> = [
  { id: 'none', label: 'بدون' },
  { id: 'tag', label: 'القلب الجلدي' },
  { id: 'tassel', label: 'شُرّابة' },
  { id: 'star', label: 'نجمة' },
  { id: 'heart', label: 'قلب' },
  { id: 'crescent', label: 'هلال' },
];

const GOLD = '#C9A24A';
const GOLD_DARK = '#8A6A22';

/** Small preview of a charm for the settings grid. */
export const CharmThumb: React.FC<{ id: Exclude<RibbonCharmId, 'custom'> }> = ({ id }) =>
  id === 'none' ? (
    <span className="text-[9px] text-[#8A8378]">بدون</span>
  ) : id === 'tag' ? (
    <img src={heartTagUrl} alt="" className="h-6 w-auto object-contain" />
  ) : (
    <CharmArt id={id} size={14} />
  );

export const CharmArt: React.FC<{ id: Exclude<RibbonCharmId, 'none' | 'custom' | 'tag'>; size?: number }> = ({ id, size = 22 }) => {
  if (id === 'tassel')
    return (
      <svg width={size} height={size * 1.4} viewBox="0 0 20 28" aria-hidden="true">
        <rect x="7" y="0" width="6" height="5" rx="2" fill={GOLD} stroke={GOLD_DARK} strokeWidth="0.6" />
        <path d="M5 5h10l1.5 3h-13z" fill={GOLD} stroke={GOLD_DARK} strokeWidth="0.6" />
        {Array.from({ length: 7 }).map((_, i) => (
          <path key={i} d={`M${4 + i * 2} 8 L${3.5 + i * 2.15} 27`} stroke={i % 2 ? GOLD_DARK : GOLD} strokeWidth="1.3" strokeLinecap="round" />
        ))}
      </svg>
    );
  if (id === 'star')
    return (
      <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true">
        <polygon
          points="10,1 12.6,7.2 19.2,7.6 14.1,11.8 15.8,18.4 10,14.7 4.2,18.4 5.9,11.8 0.8,7.6 7.4,7.2"
          fill={GOLD}
          stroke={GOLD_DARK}
          strokeWidth="0.8"
          strokeLinejoin="round"
        />
      </svg>
    );
  if (id === 'heart')
    return (
      <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true">
        <path
          d="M10 17.5 C4 13 1.5 10 1.5 6.6 A4.2 4.2 0 0 1 10 4.6 A4.2 4.2 0 0 1 18.5 6.6 C18.5 10 16 13 10 17.5Z"
          fill="#B23A3A"
          stroke="#6E1F1F"
          strokeWidth="0.8"
        />
      </svg>
    );
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true">
      <path d="M13.5 2.2 A8 8 0 1 0 17.8 14.5 A6.4 6.4 0 1 1 13.5 2.2Z" fill={GOLD} stroke={GOLD_DARK} strokeWidth="0.8" />
    </svg>
  );
};

/** The charm with its little ring, placed above the strap's end. */
export const RibbonCharm: React.FC<{ charm?: RibbonCharmId; imageUrl?: string; scale?: number }> = ({
  charm = 'none',
  imageUrl,
  scale = 1,
}) => {
  if (charm === 'none' || (charm === 'custom' && !imageUrl)) return null;
  const size = Math.round(22 * scale);
  return (
    <span
      aria-hidden="true"
      className="ribbon-charm absolute left-1/2 -translate-x-1/2 flex flex-col items-center pointer-events-none"
      style={{ bottom: 'calc(100% - 4px)' }}
    >
      {charm === 'custom' && imageUrl ? (
        <img src={imageUrl} alt="" style={{ height: size * 1.3, width: 'auto', maxWidth: size * 2.4 }} className="object-contain drop-shadow-[0_2px_2px_rgba(0,0,0,0.35)]" />
      ) : charm === 'tag' ? (
        <img src={heartTagUrl} alt="" style={{ height: size * 1.6, width: 'auto' }} className="object-contain drop-shadow-[0_2px_2px_rgba(0,0,0,0.35)]" />
      ) : (
        <span className="drop-shadow-[0_2px_2px_rgba(0,0,0,0.35)]">
          <CharmArt id={charm as Exclude<RibbonCharmId, 'none' | 'custom' | 'tag'>} size={size} />
        </span>
      )}
      {/* ring joining the charm to the strap */}
      <span className="block w-[9px] h-[9px] -mt-[1px] rounded-full border-[2px]" style={{ borderColor: GOLD }} />
    </span>
  );
};
