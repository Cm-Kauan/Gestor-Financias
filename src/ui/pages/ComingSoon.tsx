export function ComingSoon({ title, phase, items }: { title: string; phase: string; items: string[] }) {
  return (
    <>
      <div className="page-header"><h1>{title}</h1></div>
      <section className="card">
        <p><span className="pill">Em construção · {phase}</span></p>
        <p style={{ marginTop: 10 }}>Esta área ainda não foi implementada. O que está planejado:</p>
        <ul className="soon-list">{items.map((i) => <li key={i}>{i}</li>)}</ul>
      </section>
    </>
  );
}
