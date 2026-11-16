// Random placeholder text for testing the chat layout. Deliberately obvious filler (not medical advice).
// Replace with the real assistant (Gemini) later.

const words = (
  "lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna " +
  "aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute " +
  "irure in reprehenderit voluptate velit esse cillum fugiat nulla pariatur excepteur sint occaecat cupidatat non " +
  "proident sunt culpa qui officia deserunt mollit anim id est laborum"
).split(" ");

const pick = <T>(list: T[]): T => list[Math.floor(Math.random() * list.length)];
const between = (min: number, max: number): number => min + Math.floor(Math.random() * (max - min + 1));

const sentence = (): string => {
  const n = between(6, 16);
  const text = Array.from({ length: n }, () => pick(words)).join(" ");
  const withComma = n > 10 ? text.replace(/^((?:\S+ ){4}\S+) /, "$1, ") : text;
  return `${withComma[0].toUpperCase()}${withComma.slice(1)}.`;
};

const paragraph = (): string => Array.from({ length: between(2, 4) }, sentence).join(" ");

export type Block =
  | { type: "p"; text: string }
  | { type: "h"; text: string }
  | { type: "ul"; items: string[] }
  | { type: "ol"; items: string[] };

// A random reply made of a few paragraphs, sometimes with a heading and a list, to exercise the layout.
export const randomReply = (): Block[] => {
  const blocks: Block[] = [{ type: "p", text: `[Test reply] ${paragraph()}` }];
  if (Math.random() < 0.5) {
    blocks.push({ type: "h", text: sentence().replace(/\.$/, "") });
    blocks.push({ type: Math.random() < 0.5 ? "ul" : "ol", items: Array.from({ length: between(3, 5) }, sentence) });
  }
  for (let i = between(0, 2); i > 0; i--) blocks.push({ type: "p", text: paragraph() });
  return blocks;
};

export const plainText = (blocks: Block[]): string =>
  blocks.map((b) => (b.type === "ul" || b.type === "ol" ? b.items.join(" ") : b.text)).join(" ");
