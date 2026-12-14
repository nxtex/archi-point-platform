import type { NoticeBlock } from "@/lib/archi/contract";

export function NoticeWidget({ block }: { block: NoticeBlock }) {
  return <p className="ax-notice" data-tone={block.tone} role="note">{block.message}</p>;
}
