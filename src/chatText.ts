// Turns the assistant's text reply into the blocks the chat screen draws (paragraphs, headings, lists).
// The assistant is told to answer in plain text, but this also copes with the odd bit of markdown.

export type Block =
  | { type: "p"; text: string }
  | { type: "h"; text: string }
  | { type: "ul"; items: string[] }
  | { type: "ol"; items: string[] };

// Removes inline markdown marks (bold, italics, code) and keeps the words.
const plain = (s: string): string =>
  s
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/__(.+?)__/g, "$1")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/(^|\s)\*(\S[^*]*?)\*(?=\s|$|[.,;:!?])/g, "$1$2")
    .replace(/\s+/g, " ")
    .trim();

export const parseReply = (text: string): Block[] => {
  const blocks: Block[] = [];
  let para: string[] = [];
  let list: { type: "ul" | "ol"; items: string[] } | null = null;

  const flushPara = (): void => {
    const t = plain(para.join(" "));
    if (t) blocks.push({ type: "p", text: t });
    para = [];
  };
  const flushList = (): void => {
    if (list && list.items.length) blocks.push(list);
    list = null;
  };

  for (const line of text.replace(/\r/g, "").split("\n")) {
    const t = line.trim();
    if (!t) {
      flushPara();
      flushList();
      continue;
    }
    const heading = /^#{1,6}\s+(.+)$/.exec(t);
    const bullet = /^[-*•]\s+(.+)$/.exec(t);
    const numbered = /^\d+[.)]\s+(.+)$/.exec(t);
    if (heading) {
      flushPara();
      flushList();
      const h = plain(heading[1]);
      if (h) blocks.push({ type: "h", text: h });
    } else if (bullet || numbered) {
      flushPara();
      const type = bullet ? "ul" : "ol";
      if (list && list.type !== type) flushList();
      list ??= { type, items: [] };
      const item = plain((bullet ?? numbered)![1]);
      if (item) list.items.push(item);
    } else {
      flushList();
      para.push(t);
    }
  }
  flushPara();
  flushList();
  return blocks.length ? blocks : [{ type: "p", text: plain(text) || "…" }];
};

export const plainText = (blocks: Block[]): string =>
  blocks.map((b) => (b.type === "ul" || b.type === "ol" ? b.items.join(" ") : b.text)).join(" ");
