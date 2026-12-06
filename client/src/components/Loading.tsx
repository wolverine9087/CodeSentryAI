export default function Loading({ label = 'Analyzing code…' }: { label?: string }) {
  return (
    <div className="p-7 text-center text-muted">
      <div className="progress">
        <span style={{ width: '70%' }} />
      </div>
      <p className="mt-3">{label}</p>
    </div>
  );
}
