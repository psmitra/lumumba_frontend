/** The empty page (header, sidebars, grey posts) shown while the session is checked after a refresh. */
export default function PageSkeleton() {
  const post = (k) => (
    <div className="card post skel" key={k}>
      <div className="skel-row">
        <i className="skel-c" />
        <div className="skel-l">
          <i />
          <i style={{ width: '40%' }} />
        </div>
      </div>
      <i className="skel-img" />
    </div>
  );
  const lines = (n) => (
    <div className="skel ps-lines">
      {Array.from({ length: n }, (_, i) => (
        <i key={i} />
      ))}
    </div>
  );
  return (
    <div aria-busy="true" aria-label="Loading">
      <header className="topbar">
        <span className="brand">
          <img src="/brand/lumumba-dark.png" alt="Lumumba" />
        </span>
      </header>
      <div className="shell">
        <aside className="side">{lines(5)}</aside>
        <main className="main">{[0, 1].map(post)}</main>
        <aside className="right">{lines(3)}</aside>
      </div>
    </div>
  );
}
