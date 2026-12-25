// A frame that keeps its area on the page but changes shape, the way a crop does.
// Everything it can show is stacked inside; `at` picks one.
export function AspectFrame({ items, at, render, className = '' }) {
  const ratio = items[at].w / items[at].h
  return (
    <div className={`aspect ${className}`}>
      <div className="aspect-frame" style={{ '--ratio': ratio.toFixed(4) }}>
        {items.map((it, i) => <div key={i} className={`aspect-item ${i === at ? 'on' : ''}`} aria-hidden={i !== at}>{render(it, i)}</div>)}
      </div>
    </div>
  )
}
