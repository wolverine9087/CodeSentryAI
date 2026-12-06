export default function CodeEditor({
  value,
  onChange
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <textarea
      className="editor"
      spellCheck={false}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={'// Paste code here\nfunction example() {\n  return "Ready for review";\n}'}
    />
  );
}
