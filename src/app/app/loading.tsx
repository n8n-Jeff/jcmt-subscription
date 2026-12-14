export default function AppLoading() {
  return (
    <div className="stack" aria-busy="true" aria-live="polite">
      <div className="page-header">
        <div>
          <div className="hero-mark">Loading</div>
          <h1>Opening…</h1>
        </div>
      </div>
      <div className="row">
        <div className="card" style={{ flex: 1, minHeight: 88 }} />
        <div className="card" style={{ flex: 1, minHeight: 88 }} />
        <div className="card" style={{ flex: 1, minHeight: 88 }} />
      </div>
      <div className="card" style={{ minHeight: 220 }} />
    </div>
  );
}
