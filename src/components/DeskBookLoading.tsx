import type React from 'react';
/** Loading animation adapted from the book HTML/CSS supplied by the owner.
 * Original inspiration: https://codepen.io/aaroniker/pen/zYOewEP */
export function DeskBookLoading() {
  return (
    <div role="status" aria-label="جارٍ التحميل" className="raqim-loading-screen">
      <div className="raqim-book-loader" aria-hidden="true">
        <div className="spine"/>
        {[1,2,3,4].map(n=><div key={n} className="page" style={{'--page-num':n} as React.CSSProperties}/>)}
        <div className="page static right"/><div className="page static left"/>
      </div>
    </div>
  );
}
