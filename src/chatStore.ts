import { collection, deleteDoc, doc, getDocs, setDoc } from "firebase/firestore";
import { db } from "./firebase";

// Saved chats. Each patient's conversations are kept in this browser at once (so the chat is there straight
// away, even offline) and copied to their own private place in Firestore (users/{uid}/chats/{id}), so they
// are still there after logging in on another device. If Firestore is not reachable the browser copy still works.

export interface StoredMessage {
  who: "bot" | "you";
  text: string;
}

export interface StoredChat {
  id: string;
  title: string;
  updatedAt: number; // milliseconds
  messages: StoredMessage[];
}

const MAX_CHATS = 30;
const MAX_MESSAGES = 200;
const MAX_TEXT = 4000;

const key = (uid: string): string => `daktarly.chats.v1.${uid}`;

export const newChatId = (): string => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

const clean = (raw: unknown): StoredChat | null => {
  if (!raw || typeof raw !== "object") return null;
  const c = raw as Record<string, unknown>;
  if (typeof c.id !== "string" || !c.id || typeof c.title !== "string" || !Array.isArray(c.messages)) return null;
  const messages: StoredMessage[] = [];
  for (const m of c.messages.slice(-MAX_MESSAGES)) {
    if (!m || typeof m !== "object") continue;
    const { who, text } = m as Record<string, unknown>;
    if ((who !== "bot" && who !== "you") || typeof text !== "string" || !text) continue;
    messages.push({ who, text: text.slice(0, MAX_TEXT) });
  }
  if (!messages.length) return null;
  return { id: c.id, title: c.title.slice(0, 80), updatedAt: typeof c.updatedAt === "number" ? c.updatedAt : 0, messages };
};

const newest = (list: StoredChat[]): StoredChat[] => [...list].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, MAX_CHATS);

export const readLocalChats = (uid: string): StoredChat[] => {
  try {
    const parsed = JSON.parse(localStorage.getItem(key(uid)) ?? "[]") as unknown;
    return Array.isArray(parsed) ? newest(parsed.map(clean).filter((c): c is StoredChat => c !== null)) : [];
  } catch {
    return [];
  }
};

const writeLocal = (uid: string, chats: StoredChat[]): void => {
  try {
    localStorage.setItem(key(uid), JSON.stringify(newest(chats)));
  } catch {
    /* storage is full or unavailable */
  }
};

const pushRemote = async (uid: string, chat: StoredChat): Promise<void> => {
  if (!db) return;
  await setDoc(doc(db, "users", uid, "chats", chat.id), { title: chat.title, messages: chat.messages, updatedAt: chat.updatedAt });
};

// Saves one chat (new or changed).
export const saveChat = (uid: string, chat: StoredChat): void => {
  const others = readLocalChats(uid).filter((c) => c.id !== chat.id);
  writeLocal(uid, [...others, chat]);
  pushRemote(uid, chat).catch((e) => console.warn("Could not copy the chat to the account:", e));
};

export const deleteChat = (uid: string, id: string): void => {
  writeLocal(uid, readLocalChats(uid).filter((c) => c.id !== id));
  if (!db) return;
  deleteDoc(doc(db, "users", uid, "chats", id)).catch((e) => console.warn("Could not delete the chat from the account:", e));
};

// Brings the chats kept in the account together with the ones in this browser (the newer copy of each wins)
// and returns the result, newest first.
export const syncChats = async (uid: string): Promise<StoredChat[]> => {
  if (!db) return readLocalChats(uid);
  const snap = await getDocs(collection(db, "users", uid, "chats"));
  const local = readLocalChats(uid); // read after the wait, so a chat started meanwhile is not lost
  const merged = new Map<string, StoredChat>(local.map((c) => [c.id, c]));
  const remoteIds = new Set<string>();
  for (const d of snap.docs) {
    remoteIds.add(d.id);
    const chat = clean({ ...d.data(), id: d.id });
    if (!chat) continue;
    const have = merged.get(chat.id);
    if (!have || chat.updatedAt > have.updatedAt) merged.set(chat.id, chat);
  }
  const all = newest([...merged.values()]);
  writeLocal(uid, all);
  // Chats that only exist in this browser (made before saving, or while offline) are copied to the account.
  for (const c of all) if (!remoteIds.has(c.id)) pushRemote(uid, c).catch(() => undefined);
  return all;
};
