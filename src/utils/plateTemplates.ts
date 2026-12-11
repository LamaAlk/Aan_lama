/**
 * Ready name-card shapes for the notebook cover (cut from Lama's pictures).
 * The card is the picture itself; the notebook's name sits on top of it.
 */
import longCream from '../assets/plates/plate-long-cream.webp';
import longBrown from '../assets/plates/plate-long-brown.webp';
import ovalPins from '../assets/plates/plate-oval-pins.webp';
import hex from '../assets/plates/plate-hex.webp';
import star from '../assets/plates/plate-star.webp';


export type PlateTemplateId =
  | 'tpl-long-cream'
  | 'tpl-long-brown'
  | 'tpl-oval-pins'
  | 'tpl-hex'
  | 'tpl-star';

export interface PlateTemplate {
  id: PlateTemplateId;
  label: string;
  url: string;
  /** width ÷ height of the picture */
  ratio: number;
  /** card width on the cover (px) */
  width: number;
  /** default ink for the name */
  ink: string;
  /** where the writing area is, as insets (%) — top, right, bottom, left */
  text: [number, number, number, number];
  /** tilt of the paper (degrees); the name follows it */
  angle?: number;
  /** which set it belongs to in the list */
  group: string;
}

export const PLATE_TEMPLATES: PlateTemplate[] = [
  { id: 'tpl-long-cream', label: 'مستطيل فاتح', url: longCream, ratio: 404 / 110, width: 176, ink: '#4A3826', text: [22, 9, 22, 9], group: 'بطاقات' },
  { id: 'tpl-long-brown', label: 'مستطيل بني', url: longBrown, ratio: 404 / 109, width: 176, ink: '#F6EBD8', text: [22, 9, 22, 9], group: 'بطاقات' },
  { id: 'tpl-oval-pins', label: 'بيضاوي بدبابيس', url: ovalPins, ratio: 504 / 208, width: 164, ink: '#4A3826', text: [24, 22, 24, 22], group: 'بطاقات' },
  { id: 'tpl-hex', label: 'سداسي', url: hex, ratio: 520 / 409, width: 136, ink: '#3B2E22', text: [26, 14, 26, 14], group: 'بطاقات' },
  { id: 'tpl-star', label: 'مُسنّن', url: star, ratio: 520 / 293, width: 160, ink: '#5A4426', text: [22, 16, 26, 16], group: 'بطاقات' },
];

/** The list grouped for the settings panel, in order. */
export const PLATE_TEMPLATE_GROUPS = Array.from(new Set(PLATE_TEMPLATES.map((t) => t.group))).map((g) => ({
  group: g,
  items: PLATE_TEMPLATES.filter((t) => t.group === g),
}));

/** Font size that fits the writing area of a card of width `cardWidth` (px). */
export const plateFontPx = (t: PlateTemplate, cardWidth: number, title: string) => {
  const H = cardWidth / t.ratio;
  const boxH = ((100 - t.text[0] - t.text[2]) / 100) * H;
  const boxW = ((100 - t.text[1] - t.text[3]) / 100) * cardWidth;
  const byHeight = boxH * 0.42;
  const byWidth = boxW / Math.max(4, title.length * 0.58);
  return Math.max(8, Math.min(24, byHeight, byWidth));
};

export const plateTemplateById = (id?: string) => PLATE_TEMPLATES.find((t) => t.id === id);
