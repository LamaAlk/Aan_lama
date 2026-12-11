import React from 'react';

/* ١. مسارات SVG المرسومة بلا خلفية وقابلة للتلوين بالكامل لجميع الأرقام والرموز */
export const CALLIGRAPHIC_GLYPHS: Record<string, { w: number; d: string }> = {
  '0': {
    w: 58,
    d: 'M29 36 C36 44 43 50 49 54 C42 60 35 67 29 74 C23 67 16 60 9 54 C15 50 22 44 29 36 Z',
  },
  '1': {
    w: 44,
    d: 'M25 6 C29 19 32 45 33 78 C27 85 23 93 20 100 C18 76 13 48 6 32 C14 23 20 14 25 6 Z',
  },
  '2': {
    w: 68,
    d: 'M20 6 C26 24 38 35 51 35 C60 35 64 26 65 11 L67 11 C67 36 57 59 38 61 C31 62 25 59 21 56 C25 70 29 82 32 90 C28 95 25 100 22 106 C19 80 12 49 4 31 C11 22 16 14 20 6 Z',
  },
  '3': {
    w: 78,
    d: 'M18 6 C23 23 32 33 43 33 C53 33 59 24 62 11 L64 11 C63 18 62 24 64 28 C67 33 73 33 76 11 L78 11 C78 36 69 57 54 58 C47 58 42 54 39 48 C34 55 27 59 19 59 C15 59 12 58 9 56 C14 71 19 84 22 93 C18 98 15 102 13 107 C10 81 5 51 1 30 C8 22 13 14 18 6 Z',
  },
  '4': {
    w: 66,
    d: 'M54 10 L49 34 C31 35 16 40 13 46 C12 49 22 52 46 52 L44 66 C23 67 11 72 10 78 C9 83 22 85 45 83 C51 82 57 81 62 79 L62 81 C54 85 49 91 48 98 C40 102 31 103 23 102 C11 101 5 94 6 84 C7 76 12 70 22 66 C13 62 9 56 10 47 C12 31 30 14 54 10 Z',
  },
  '5': {
    w: 68,
    d: 'M34 22 C52 22 64 41 64 66 C64 87 52 101 34 101 C16 101 4 87 4 66 C4 41 16 22 34 22 Z M34 42 C18 42 8 50 7 61 C8 73 19 80 35 80 C50 80 60 74 62 65 C60 51 49 42 34 42 Z',
  },
  '6': {
    w: 64,
    d: 'M12 10 C28 13 44 13 58 10 C54 29 55 56 62 74 C55 81 50 90 48 100 L46 100 C40 82 39 54 44 33 C32 37 19 37 8 34 L12 10 Z',
  },
  '7': {
    w: 68,
    d: 'M16 12 C23 26 30 47 35 68 C41 47 48 26 55 12 L57 12 C57 22 59 31 62 39 C51 54 41 75 35 96 L33 96 C26 75 16 54 6 41 C9 31 13 21 16 12 Z',
  },
  '8': {
    w: 68,
    d: 'M34 12 C41 33 51 54 62 67 C59 77 55 87 52 96 C45 82 38 61 33 40 C27 61 20 82 13 96 L11 96 C11 86 9 77 6 69 C17 54 27 33 34 12 Z',
  },
  '9': {
    w: 66,
    d: 'M27 10 C42 10 51 24 61 52 L65 65 C58 76 56 89 58 102 C50 84 42 63 36 41 C33 31 27 25 18 24 C10 23 6 29 6 36 C6 44 14 48 28 48 C34 48 39 47 43 46 C37 51 34 57 34 64 C27 65 20 65 14 62 C5 58 2 49 2 38 C2 22 13 10 27 10 Z',
  },
  ':': {
    w: 22,
    d: 'M11 36 L16 42 L11 48 L6 42 Z M11 66 L16 72 L11 78 L6 72 Z',
  },
  '-': {
    w: 36,
    d: 'M6 52 L30 50 L28 58 L4 60 Z',
  },
  '+': {
    w: 40,
    d: 'M17 34 L23 34 L23 51 L35 51 L35 57 L23 57 L23 74 L17 74 L17 57 L5 57 L5 51 L17 51 Z',
  },
};

/* ٢. مسارات SVG المرسومة بلا خلفية وقابلة للتلوين لأيام الأسبوع السبعة */
export const DAY_SVG_MAP: Record<number, { w: number; h: number; d: string }> = {
  0: {
    w: 220,
    h: 90,
    d: 'M205 14 L212 8 L212 66 C212 72 208 75 201 75 L199 73 C203 71 205 68 205 63 Z M190 12 L197 6 L197 58 C197 69 191 75 180 75 C172 75 167 71 165 65 C160 72 153 75 145 75 C139 75 135 73 132 70 C128 73 123 75 117 75 C111 75 107 73 104 70 L94 70 C90 73 85 75 79 75 C70 75 64 70 63 62 L53 62 C49 71 41 76 31 76 C17 76 9 68 9 55 C9 42 18 32 30 32 C38 32 44 37 46 45 L178 45 C185 45 190 41 190 34 Z M15 54 C15 62 21 67 30 67 C37 67 42 63 43 57 C39 49 34 45 28 45 C20 45 15 49 15 54 Z M124 20 L130 14 L136 20 L130 26 Z M112 20 L118 14 L124 20 L118 26 Z M25 18 L31 12 L37 18 L31 24 Z M13 18 L19 12 L25 18 L19 24 Z',
  },
  1: {
    w: 210,
    h: 90,
    d: 'M195 14 L202 8 L202 66 C202 72 198 75 191 75 L189 73 C193 71 195 68 195 63 Z M180 12 L187 6 L187 58 C187 69 181 75 169 75 C161 75 155 71 153 64 L112 64 C105 64 100 60 99 53 C95 69 83 78 65 78 C54 78 46 74 42 67 L22 67 C14 67 9 62 9 54 C9 45 15 39 24 39 C30 39 35 43 37 49 L93 49 C96 36 105 28 117 28 C126 28 132 33 135 41 L170 41 C176 41 180 37 180 31 Z M105 49 C105 53 108 55 113 55 L126 55 C124 44 119 39 113 39 C108 39 105 43 105 49 Z M52 62 C55 67 60 70 67 70 C77 70 84 65 87 57 L52 57 Z M168 15 L174 9 L180 15 L174 21 Z',
  },
  2: {
    w: 225,
    h: 90,
    d: 'M210 14 L217 8 L217 66 C217 72 213 75 206 75 L204 73 C208 71 210 68 210 63 Z M195 12 L202 6 L202 58 C202 69 196 75 184 75 C177 75 171 71 169 64 L134 64 C129 71 122 75 113 75 C107 75 103 73 100 70 C96 73 91 75 85 75 C79 75 75 73 72 70 L32 70 C21 70 15 64 15 53 C15 43 21 36 31 36 C38 36 43 40 45 47 L166 47 C171 47 175 43 175 37 L175 12 L182 6 Z M21 53 C21 59 25 62 32 62 L39 62 C37 51 33 46 27 46 C23 46 21 49 21 53 Z M152 16 L158 10 L164 16 L158 22 Z M140 16 L146 10 L152 16 L146 22 Z M128 16 L134 10 L140 16 L134 22 Z M112 22 L118 16 L124 22 L118 28 Z M100 22 L106 16 L112 22 L106 28 Z M26 18 L32 12 L38 18 L32 24 Z M14 18 L20 12 L26 18 L20 24 Z',
  },
  3: {
    w: 245,
    h: 90,
    d: 'M230 14 L237 8 L237 66 C237 72 233 75 226 75 L224 73 C228 71 230 68 230 63 Z M215 12 L222 6 L222 58 C222 69 216 75 204 75 C197 75 192 71 189 65 L178 65 L178 14 L185 8 L185 57 L199 57 C209 57 215 51 215 41 Z M156 14 L163 8 L163 57 L178 57 L178 65 L156 65 Z M96 65 L96 57 L156 57 L156 65 Z M84 14 L91 8 L91 57 L96 57 L96 65 L84 65 Z M34 65 L34 57 L84 57 L84 65 Z M12 79 C17 74 23 70 29 67 C24 64 21 59 21 53 C21 45 27 40 35 40 C42 40 47 45 47 52 C47 58 43 63 36 66 L36 71 C29 73 21 76 14 81 Z M118 20 L124 14 L130 20 L124 26 Z M106 20 L112 14 L118 20 L112 26 Z M94 20 L100 14 L106 20 L100 26 Z',
  },
  4: {
    w: 235,
    h: 90,
    d: 'M220 14 L227 8 L227 66 C227 72 223 75 216 75 L214 73 C218 71 220 68 220 63 Z M205 12 L212 6 L212 58 C212 69 206 75 194 75 C187 75 182 71 179 65 L168 65 L168 14 L175 8 L175 57 L189 57 C199 57 205 51 205 41 Z M132 57 L168 57 L168 65 L132 65 Z M94 57 C96 42 105 33 118 33 C128 33 134 39 135 49 L135 65 L94 65 Z M103 57 L126 57 L126 50 C125 44 121 41 116 41 C109 41 104 47 103 57 Z M68 57 L94 57 L94 65 L68 65 Z M56 14 L63 8 L63 57 L68 57 L68 65 L56 65 Z M34 57 L56 57 L56 65 L34 65 Z M12 79 C17 74 23 70 29 67 C24 64 21 59 21 53 C21 45 27 40 35 40 C42 40 47 45 47 52 C47 58 43 63 36 66 L36 71 C29 73 21 76 14 81 Z M198 15 L204 9 L210 15 L204 21 Z',
  },
  5: {
    w: 225,
    h: 90,
    d: 'M210 14 L217 8 L217 66 C217 72 213 75 206 75 L204 73 C208 71 210 68 210 63 Z M195 12 L202 6 L202 58 C202 69 196 75 184 75 C177 75 171 71 169 64 L126 64 C121 71 114 75 105 75 C99 75 95 73 92 70 C88 73 83 75 77 75 C71 75 67 73 64 70 L28 70 C18 70 12 64 12 53 C12 43 18 36 28 36 C35 36 40 40 42 47 L162 47 C167 47 171 43 171 37 L171 12 L178 6 Z M18 53 C18 59 22 62 29 62 L36 62 C34 51 30 46 24 46 C20 46 18 49 18 53 Z M110 20 L116 14 L122 20 L116 26 Z M98 20 L104 14 L110 20 L104 26 Z M86 20 L92 14 L98 20 L92 26 Z M24 18 L30 12 L36 18 L30 24 Z M12 18 L18 12 L24 18 L18 24 Z',
  },
  6: {
    w: 215,
    h: 90,
    d: 'M200 14 L207 8 L207 66 C207 72 203 75 196 75 L194 73 C198 71 200 68 200 63 Z M185 12 L192 6 L192 58 C192 69 186 75 174 75 C167 75 162 71 159 65 L146 65 C140 72 132 76 122 76 C113 76 106 72 103 66 C98 72 91 76 82 76 C73 76 66 71 63 64 L52 64 C48 72 40 76 30 76 C17 76 9 68 9 55 C9 42 18 32 30 32 C38 32 44 37 46 45 L170 45 C177 45 181 41 181 34 Z M15 54 C15 62 21 67 30 67 C37 67 42 63 43 57 C39 49 34 45 28 45 C20 45 15 49 15 54 Z M122 79 L128 73 L134 79 L128 85 Z M25 18 L31 12 L37 18 L31 24 Z M13 18 L19 12 L25 18 L19 24 Z',
  },
};

/* ٣. مسارات SVG المرسومة بلا خلفية وقابلة للتلوين للأشهر الميلادية الاثني عشر */
export const MONTH_SVG_MAP: Record<number, { w: number; h: number; d: string }> = {
  0: { w: 155, h: 72, d: 'M140 12 L146 7 L146 54 C146 59 143 62 137 62 L135 60 C138 58 140 56 140 52 Z M105 54 L132 54 L132 61 L105 61 Z M94 12 L100 7 L100 54 L105 54 L105 61 L94 61 Z M52 54 L94 54 L94 61 L52 61 Z M24 54 L52 54 L52 61 L24 61 Z M12 12 L18 7 L18 54 L24 54 L24 61 L12 61 Z M116 18 L121 13 L126 18 L121 23 Z M34 18 L39 13 L44 18 L39 23 Z' },
  1: { w: 165, h: 72, d: 'M150 12 L156 7 L156 54 C156 59 153 62 147 62 L145 60 C148 58 150 56 150 52 Z M112 54 L142 54 L142 61 L112 61 Z M74 54 C76 42 84 35 95 35 C104 35 110 40 111 49 L111 61 L74 61 Z M82 54 L103 54 L103 48 C102 43 99 41 94 41 C88 41 84 46 82 54 Z M42 54 L74 54 L74 61 L42 61 Z M12 54 C14 42 22 35 33 35 C41 35 46 40 47 49 L47 61 L12 61 Z M20 54 L39 54 C38 44 34 41 29 41 C24 41 21 46 20 54 Z' },
  2: { w: 145, h: 72, d: 'M130 12 L136 7 L136 54 C136 59 133 62 127 62 L125 60 C128 58 130 56 130 52 Z M92 54 L122 54 L122 61 L92 61 Z M56 54 L92 54 L92 61 L56 61 Z M45 12 L51 7 L51 54 L56 54 L56 61 L45 61 Z M14 54 L45 54 L45 61 L14 61 Z M72 18 L77 13 L82 18 L77 23 Z' },
  3: { w: 155, h: 72, d: 'M140 12 L146 7 L146 54 C146 59 143 62 137 62 L135 60 C138 58 140 56 140 52 Z M102 54 L132 54 L132 61 L102 61 Z M64 54 C66 42 74 35 85 35 C94 35 100 40 101 49 L101 61 L64 61 Z M72 54 L93 54 L93 48 C92 43 89 41 84 41 C78 41 74 46 72 54 Z M34 54 L64 54 L64 61 L34 61 Z M23 12 L29 7 L29 54 L34 54 L34 61 L23 61 Z M10 54 L23 54 L23 61 L10 61 Z' },
  4: { w: 130, h: 72, d: 'M115 12 L121 7 L121 54 C121 59 118 62 112 62 L110 60 C113 58 115 56 115 52 Z M78 54 L108 54 L108 61 L78 61 Z M42 54 L78 54 L78 61 L42 61 Z M12 54 C14 42 22 35 33 35 C41 35 46 40 47 49 L47 61 L12 61 Z M20 54 L39 54 C38 44 34 41 29 41 C24 41 21 46 20 54 Z M92 18 L97 13 L102 18 L97 23 Z' },
  5: { w: 145, h: 72, d: 'M130 12 L136 7 L136 54 C136 59 133 62 127 62 L125 60 C128 58 130 56 130 52 Z M92 54 L122 54 L122 61 L92 61 Z M54 54 L92 54 L92 61 L54 61 Z M14 54 C16 42 24 35 35 35 C44 35 50 40 51 49 L51 61 L14 61 Z M22 54 L43 54 C42 44 38 41 33 41 C27 41 23 46 22 54 Z M72 18 L77 13 L82 18 L77 23 Z' },
  6: { w: 155, h: 72, d: 'M140 12 L146 7 L146 54 C146 59 143 62 137 62 L135 60 C138 58 140 56 140 52 Z M102 54 L132 54 L132 61 L102 61 Z M64 54 L102 54 L102 61 L64 61 Z M24 54 L64 54 L64 61 L24 61 Z M12 12 L18 7 L18 54 L24 54 L24 61 L12 61 Z M82 18 L87 13 L92 18 L87 23 Z M42 18 L47 13 L52 18 L47 23 Z' },
  7: { w: 175, h: 72, d: 'M160 12 L166 7 L166 54 C166 59 163 62 157 62 L155 60 C158 58 160 56 160 52 Z M122 54 L152 54 L152 61 L122 61 Z M84 54 L122 54 L122 61 L84 61 Z M44 54 L84 54 L84 61 L44 61 Z M12 54 C14 42 22 35 33 35 C41 35 46 40 47 49 L47 61 L12 61 Z M20 54 L39 54 C38 44 34 41 29 41 C24 41 21 46 20 54 Z M102 18 L107 13 L112 18 L107 23 Z M62 18 L67 13 L72 18 L67 23 Z' },
  8: { w: 175, h: 72, d: 'M160 12 L166 7 L166 54 C166 59 163 62 157 62 L155 60 C158 58 160 56 160 52 Z M122 54 L152 54 L152 61 L122 61 Z M84 54 L122 54 L122 61 L84 61 Z M44 54 L84 54 L84 61 L44 61 Z M12 54 C14 42 22 35 33 35 C41 35 46 40 47 49 L47 61 L12 61 Z M20 54 L39 54 C38 44 34 41 29 41 C24 41 21 46 20 54 Z M102 18 L107 13 L112 18 L107 23 Z' },
  9: { w: 170, h: 72, d: 'M155 12 L161 7 L161 54 C161 59 158 62 152 62 L150 60 C153 58 155 56 155 52 Z M118 54 L148 54 L148 61 L118 61 Z M80 54 L118 54 L118 61 L80 61 Z M42 54 L80 54 L80 61 L42 61 Z M12 54 C14 42 22 35 33 35 C41 35 46 40 47 49 L47 61 L12 61 Z M20 54 L39 54 C38 44 34 41 29 41 C24 41 21 46 20 54 Z M98 18 L103 13 L108 18 L103 23 Z' },
  10: { w: 165, h: 72, d: 'M150 12 L156 7 L156 54 C156 59 153 62 147 62 L145 60 C148 58 150 56 150 52 Z M112 54 L142 54 L142 61 L112 61 Z M74 54 L112 54 L112 61 L74 61 Z M36 54 L74 54 L74 61 L36 61 Z M12 54 C14 42 22 35 33 35 C41 35 46 40 47 49 L47 61 L12 61 Z M20 54 L39 54 C38 44 34 41 29 41 C24 41 21 46 20 54 Z M92 18 L97 13 L102 18 L97 23 Z M54 18 L59 13 L64 18 L59 23 Z' },
  11: { w: 170, h: 72, d: 'M155 12 L161 7 L161 54 C161 59 158 62 152 62 L150 60 C153 58 155 56 155 52 Z M118 54 L148 54 L148 61 L118 61 Z M80 54 L118 54 L118 61 L80 61 Z M42 54 L80 54 L80 61 L42 61 Z M12 54 C14 42 22 35 33 35 C41 35 46 40 47 49 L47 61 L12 61 Z M20 54 L39 54 C38 44 34 41 29 41 C24 41 21 46 20 54 Z M60 18 L65 13 L70 18 L65 23 Z' },
};

export function normalizeDigits(str: string | number): string {
  return String(str)
    .replace(/[٠-٩]/g, (d) => '0123456789'['٠١٢٣٤٥٦٧٨٩'.indexOf(d)])
    .replace(/[۰-۹]/g, (d) => '0123456789'['۰۱۲۳۴۵۶۷۸۹'.indexOf(d)]);
}

export const SvgDigits: React.FC<{ value: string | number; scaleMultiplier?: number }> = ({
  value,
  scaleMultiplier = 1.25,
}) => {
  const clean = normalizeDigits(value);
  const chars = clean.split('');
  const gap = 3;
  let x = 0;
  const items: { d: string; x: number; key: string }[] = [];

  chars.forEach((ch, idx) => {
    const g = CALLIGRAPHIC_GLYPHS[ch];
    if (!g) return;
    items.push({ d: g.d, x, key: `${idx}_${ch}` });
    x += g.w + gap;
  });

  const vw = Math.max(18, x - gap);

  return (
    <span
      className="rd-svg-glyph-run is-num"
      style={{ fontSize: `${scaleMultiplier}em` }}
      aria-label={clean}
    >
      <svg
        viewBox={`0 0 ${vw} 110`}
        fill="currentColor"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        {items.map((it) => (
          <path key={it.key} d={it.d} transform={`translate(${it.x}, 0)`} />
        ))}
      </svg>
    </span>
  );
};

export const SvgDayName: React.FC<{ dayIndex: number; scaleMultiplier?: number }> = ({
  dayIndex,
  scaleMultiplier = 1.0,
}) => {
  const g = DAY_SVG_MAP[dayIndex] || DAY_SVG_MAP[0];
  return (
    <span className="rd-svg-glyph-run" style={{ fontSize: `${scaleMultiplier}em` }}>
      <svg
        viewBox={`0 0 ${g.w} ${g.h}`}
        fill="currentColor"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <path d={g.d} />
      </svg>
    </span>
  );
};

export const SvgMonthName: React.FC<{ monthIndex: number; scaleMultiplier?: number }> = ({
  monthIndex,
  scaleMultiplier = 1.0,
}) => {
  const g = MONTH_SVG_MAP[monthIndex] || MONTH_SVG_MAP[0];
  return (
    <span className="rd-svg-glyph-run" style={{ fontSize: `${scaleMultiplier}em` }}>
      <svg
        viewBox={`0 0 ${g.w} ${g.h}`}
        fill="currentColor"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <path d={g.d} />
      </svg>
    </span>
  );
};

export const SvgRichText: React.FC<{ text: string; scaleMultiplier?: number }> = ({
  text,
  scaleMultiplier = 1.25,
}) => {
  const normalized = normalizeDigits(text);
  const parts = normalized.split(/([0-9]+(?::[0-9]+)?)/g);
  return (
    <>
      {parts.map((part, idx) => {
        if (!part) return null;
        if (/^[0-9]+(?::[0-9]+)?$/.test(part)) {
          return <SvgDigits key={idx} value={part} scaleMultiplier={scaleMultiplier} />;
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </>
  );
};

export const SvgDialGlyphGroup: React.FC<{
  asciiStr: string;
  cx: number;
  cy: number;
  baseHeight: number;
  fill: string;
  opacity?: number;
  shrinkMinutes?: boolean;
}> = ({ asciiStr, cx, cy, baseHeight, fill, opacity = 1, shrinkMinutes = true }) => {
  const clean = normalizeDigits(asciiStr);
  const chars = clean.split('');
  const gap = 3;
  const colonIdx = chars.indexOf(':');

  const items = chars
    .map((ch, idx) => {
      const g = CALLIGRAPHIC_GLYPHS[ch];
      if (!g) return null;
      const isColon = ch === ':';
      const isMinDigit = shrinkMinutes && colonIdx !== -1 && idx > colonIdx;
      const scaleFactor = isColon ? 0.88 : isMinDigit ? 0.84 : 1.0;
      return { ch, idx, g, scaleFactor, w: g.w * scaleFactor };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  if (items.length === 0) return null;

  const totalUnitW = items.reduce((acc, it) => acc + it.w, 0) + gap * (items.length - 1);
  const unitScale = baseHeight / 100;
  const totalPxW = totalUnitW * unitScale;

  let cursorX = cx - totalPxW / 2;

  return (
    <g fill={fill} fillOpacity={opacity.toFixed(2)}>
      {items.map((it) => {
        const s = unitScale * it.scaleFactor;
        const yOffset = cy - 56 * s;
        const xPos = cursorX;
        cursorX += (it.w + gap) * unitScale;
        return (
          <path
            key={`${it.idx}_${it.ch}`}
            d={it.g.d}
            transform={`translate(${xPos.toFixed(2)}, ${yOffset.toFixed(2)}) scale(${s.toFixed(4)})`}
          />
        );
      })}
    </g>
  );
};
