export function Facts({
  items,
  className = "facts",
}: {
  items: [string, string][];
  className?: string;
}) {
  return (
    <dl className={className}>
      {items.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}
