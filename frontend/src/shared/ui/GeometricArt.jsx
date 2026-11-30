export function GeometricArt({ className = '' }) {
  return (
    <div className={`geometric-art ${className}`} aria-hidden="true">
      <div className="art-arch"><div /></div>
      <div className="art-circle" />
      <div className="art-window"><span /><span /><span /><span /></div>
      <div className="art-step" />
      <div className="art-bar" />
      <div className="art-small-circle" />
    </div>
  );
}
