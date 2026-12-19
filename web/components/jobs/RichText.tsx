/** نص الإعلان: يحافظ على الأسطر، والأسطر التي تبدأ بـ «-» أو «•» تصير قائمة نقطية */
export default function RichText({ text, className = "" }: { text: string; className?: string }) {
  const blocks: ({ list: false; lines: string[] } | { list: true; items: string[] })[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    const m = line.match(/^[-•*▪◦]\s*(.+)$/u) ?? line.match(/^\d+[.)-]\s*(.+)$/u);
    const last = blocks[blocks.length - 1];
    if (m) {
      if (last?.list) last.items.push(m[1]);
      else blocks.push({ list: true, items: [m[1]] });
    } else if (!line) {
      blocks.push({ list: false, lines: [] });
    } else if (last && !last.list && last.lines.length) last.lines.push(line);
    else blocks.push({ list: false, lines: [line] });
  }
  return (
    <div className={`space-y-3 text-[15px] leading-8 text-charcoal ${className}`}>
      {blocks.map((b, i) =>
        b.list ? (
          <ul key={i} className="space-y-1.5">
            {b.items.map((x, k) => (
              <li key={k} className="flex gap-2.5">
                <span aria-hidden className="mt-3 size-1.5 shrink-0 rounded-full bg-primary" />
                <span>{x}</span>
              </li>
            ))}
          </ul>
        ) : b.lines.length ? (
          <p key={i} className="whitespace-pre-line">
            {b.lines.join("\n")}
          </p>
        ) : null,
      )}
    </div>
  );
}
