import { icons } from "../icons";
import { displayName, getSession } from "../auth";
import { auth } from "../firebase";
import { avatarInner } from "../photos";
import type { Profile } from "../auth";
import { hideScrollbarWhenIdle } from "../ui";
import { parseReply, plainText } from "../chatText";
import type { Block } from "../chatText";
import { askAssistant, AssistantError, profileContext } from "../assistant";
import type { Candidate } from "../assistant";
import { loadCatalog } from "../catalog";
import type { Catalog } from "../catalog";
import { doctorsForChat } from "../recommend";
import { deleteChat, newChatId, readLocalChats, saveChat, syncChats } from "../chatStore";
import type { StoredChat } from "../chatStore";
import { isSuperAdmin } from "../applications";

// What visitors who are not logged in see: the introduction and a prompt to log in.
const intro = (): string => `
<div class="wrap chat-intro-wrap">
  <div class="chat-intro-hero">
    <div class="chat-intro-badge">
      <span class="cib-icon">${icons.spark}</span>
      <span>24/7 AI Health Assistant · Smart Triage</span>
    </div>
    <h1 class="chat-intro-title">Your Personal AI Health Companion</h1>
    <p class="chat-intro-lead">Describe your symptoms in everyday words. Daktarly's assistant analyzes what you are going through, matches you with the right specialist in Dhaka, and helps you prepare questions for your clinic visit.</p>
    
    <div class="chat-intro-actions">
      <a class="btn btn--solid" href="#/login"><span class="btn-inner"><span class="btn-text">Log in to Start Chatting</span><span class="btn-arrow">${icons.arrowRight}</span></span></a>
      <a class="btn btn--ghost" href="#/signup"><span class="btn-inner"><span class="btn-text">Create Free Account</span><span class="btn-arrow">${icons.user}</span></span></a>
    </div>
  </div>

  <div class="chat-preview-mockup" aria-hidden="true">
    <div class="cpm-window">
      <div class="cpm-top">
        <span class="cpm-bot-avatar">${icons.spark}</span>
        <div>
          <strong>Daktarly Assistant</strong>
          <span>Online · Instant Health Guidance</span>
        </div>
      </div>
      <div class="cpm-body">
        <div class="cpm-msg cpm-msg--user">
          <p>I have had a throbbing tension headache and stiff neck since yesterday.</p>
        </div>
        <div class="cpm-msg cpm-msg--bot">
          <p>A throbbing tension headache with neck stiffness can be evaluated by a <strong>Neurologist</strong> or <strong>General Physician</strong>. Are you experiencing any nausea, fever, or sensitivity to bright light?</p>
          <div class="cpm-doc-chip">
            <span class="cpm-chip-icon">${icons.stethoscope}</span>
            <span>Recommended: Dr. Sarah Rahman (Neurology · Square Hospital)</span>
          </div>
        </div>
      </div>
    </div>
  </div>

  <div class="chat-features-grid">
    <div class="cf-card">
      <div class="cf-icon">${icons.spark}</div>
      <h3>Smart Triage Guidance</h3>
      <p>Answers personalized to your age and health profile. Helps you determine how soon you need medical attention.</p>
    </div>
    <div class="cf-card">
      <div class="cf-icon">${icons.stethoscope}</div>
      <h3>Specialist Matching</h3>
      <p>Connects symptoms to verified specialists across Dhaka hospitals so you never book the wrong department.</p>
    </div>
    <div class="cf-card">
      <div class="cf-icon">${icons.calendar}</div>
      <h3>Doctor Visit Preparation</h3>
      <p>Generates relevant questions to ask during your consultation to make the most of your appointment.</p>
    </div>
  </div>
</div>`;

// ---------- Chat state (saved: in this browser at once, and in the patient's account) ----------

interface Message {
  who: "bot" | "you";
  blocks: Block[];
  text: string; // what is sent back to the assistant as the conversation so far
}

interface Conversation {
  id: string;
  title: string;
  updatedAt: number;
  messages: Message[];
}

const textBlocks = (text: string): Block[] => [{ type: "p", text }];

const conversations: Conversation[] = [];
let activeId: string | null = null; // null = a new, empty chat

const fromStored = (c: StoredChat): Conversation => ({
  id: c.id,
  title: c.title,
  updatedAt: c.updatedAt,
  messages: c.messages.map((m) => ({ who: m.who, text: m.text, blocks: m.who === "bot" ? parseReply(m.text) : textBlocks(m.text) })),
});

const toStored = (c: Conversation): StoredChat => ({
  id: c.id,
  title: c.title,
  updatedAt: c.updatedAt,
  messages: c.messages.map((m) => ({ who: m.who, text: m.text })),
});

// Puts the saved chats into the list (newest last, as the list is drawn newest first).
const loadInto = (list: StoredChat[]): void => {
  conversations.splice(0, conversations.length, ...[...list].sort((a, b) => a.updatedAt - b.updatedAt).map(fromStored));
  if (activeId !== null && !conversations.some((c) => c.id === activeId)) activeId = null;
};

// The doctors a reply names, as links to their pages, so the patient can open the doctor and book.
const doctorLinks = (text: string, catalog: Catalog | null): string => {
  if (!catalog) return "";
  const lower = text.toLowerCase();
  const found = catalog.doctors
    .filter((d) => {
      const bare = d.name.toLowerCase().replace(/^dr\.?\s+/, "").trim();
      return bare.length > 3 && lower.includes(bare);
    })
    .slice(0, 3);
  if (!found.length) return "";
  return `<div class="cx-docs">${found
    .map(
      (d) =>
        `<a class="cx-doc" href="#/doctor/${esc(d.id)}">
          <div class="cx-doc-head">
            <span class="cx-doc-icon">${icons.stethoscope}</span>
            <div class="cx-doc-names">
              <strong>${esc(d.name)}</strong>
              <span>${esc([d.specialty, d.hospital].filter(Boolean).join(" · "))}</span>
            </div>
          </div>
          <span class="cx-doc-cta">Book Appointment ${icons.arrowRight}</span>
        </a>`,
    )
    .join("")}</div>`;
};

const suggestions = [
  "I have had a throbbing headache for two days",
  "Which doctor should I see for persistent back pain?",
  "Recommend a trusted pediatrician in Dhaka",
  "Help me prepare questions for my upcoming consultation",
];

const send = `<svg class="icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z"/></svg>`;
const stop = `<svg class="icon" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>`;
const menu = `<svg class="icon" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>`;

const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const blocksHtml = (blocks: Block[]): string =>
  blocks
    .map((b) => {
      if (b.type === "h") return `<h3>${esc(b.text)}</h3>`;
      if (b.type === "p") return `<p>${esc(b.text)}</p>`;
      return `<${b.type}>${b.items.map((i) => `<li>${esc(i)}</li>`).join("")}</${b.type}>`;
    })
    .join("");

const avatar = (p: Profile): string => `<span class="avatar avatar--sm">${avatarInner(p, 36)}</span>`;

const userRoleLabel = (p: Profile): string => {
  if (p.role === "doctor_admin") return "Doctor Account";
  if (p.role === "hospital_admin") return "Hospital Admin";
  if (p.role === "super_admin") return "Super Admin";
  return "Patient Account";
};

const userDisplayName = (p: Profile): string => {
  const name = displayName(p) || p.firstName || "My Account";
  if (p.role === "doctor_admin" && !name.toLowerCase().startsWith("dr.")) {
    return `Dr. ${name}`;
  }
  return name;
};

const chatApp = (p: Profile): string => `
<div class="cx" data-section="assistant">
  <aside class="cx-side" id="cx-side" aria-label="Chats">
    <div class="cx-side-top">
      <button class="btn btn--solid cx-new" type="button" id="cx-new">
        <span class="btn-inner">
          <span class="btn-text">New chat</span>
          <span class="btn-icon">${icons.plus}</span>
        </span>
      </button>
      <button class="cx-side-close-btn" type="button" id="cx-side-close" aria-label="Close sidebar">${icons.close}</button>
    </div>
    <p class="cx-label">Recent Conversations</p>
    <ul class="cx-history" id="cx-history"></ul>
    <div class="cx-me">
      <div class="cx-me-avatar-wrap">
        ${avatar(p)}
      </div>
      <div class="cx-me-info">
        <strong id="cx-me-name">${esc(userDisplayName(p))}</strong>
        <span id="cx-me-role">${esc(userRoleLabel(p))}</span>
      </div>
    </div>
  </aside>
  <div class="cx-shade" id="cx-shade"></div>

  <section class="cx-main" aria-label="Conversation">
    <div class="cx-top">
      <button class="cx-toggle" type="button" id="cx-toggle" aria-label="Show chats">${menu}</button>
      <div class="cx-top-title-wrap">
        <span class="cx-top-spark">${icons.spark}</span>
        <span class="cx-title" id="cx-title">New conversation</span>
      </div>
    </div>
    <div class="cx-scroll" id="cx-scroll"><div class="cx-thread" id="cx-thread"></div></div>
    <form class="cx-composer" id="cx-form" autocomplete="off">
      <div class="cx-box">
        <textarea name="msg" rows="1" placeholder="Describe symptoms or ask about doctors..." aria-label="Your message"></textarea>
        <button class="cx-send" type="submit" id="cx-send" aria-label="Send">${send}</button>
      </div>
    </form>
  </section>

  <div class="cx-context-menu" id="cx-context-menu" hidden>
    <button type="button" class="cx-cm-item" data-action="rename">
      <span class="cx-cm-icon">${icons.pen}</span>
      <span>Rename</span>
    </button>
    <button type="button" class="cx-cm-item cx-cm-item--del" data-action="delete">
      <span class="cx-cm-icon">${icons.trash}</span>
      <span>Delete</span>
    </button>
  </div>

  <div class="cx-modal-backdrop" id="cx-rename-modal" hidden>
    <div class="cx-rename-dialog" role="dialog" aria-modal="true" aria-labelledby="cx-rename-title">
      <div class="cx-rename-head">
        <h3 id="cx-rename-title">Rename chat</h3>
        <button type="button" class="cx-rename-close" id="cx-rename-close" aria-label="Close">${icons.close}</button>
      </div>
      <form id="cx-rename-form">
        <div class="field">
          <label class="field-label" for="cx-rename-input">Chat title</label>
          <input type="text" id="cx-rename-input" required maxlength="80" autocomplete="off" />
        </div>
        <div class="cx-rename-actions">
          <button type="button" class="btn btn--plain" id="cx-rename-cancel">Cancel</button>
          <button type="submit" class="btn btn--solid btn--plain">Save</button>
        </div>
      </form>
    </div>
  </div>
</div>`;

export const renderChat = (): string => `<div id="chat-root"></div>`;

export const initChat = (): (() => void) => {
  const root = document.querySelector<HTMLElement>("#chat-root")!;
  let timer = 0;
  let streaming = false;
  let cancel: (() => void) | null = null;

  const paint = (): void => {
    cancel?.();
    window.clearInterval(timer);
    const session = getSession();
    if (!session) {
      document.body.classList.remove("is-chat-app");
      root.innerHTML = intro();
      return;
    }
    document.body.classList.add("is-chat-app");
    root.innerHTML = chatApp(session);
    mount(session);
  };

  const mount = (session: Profile): void => {
    const side = root.querySelector<HTMLElement>(".cx")!;
    const history = root.querySelector<HTMLElement>("#cx-history")!;
    const scroll = root.querySelector<HTMLElement>("#cx-scroll")!;
    const thread = root.querySelector<HTMLElement>("#cx-thread")!;
    const title = root.querySelector<HTMLElement>("#cx-title")!;
    const form = root.querySelector<HTMLFormElement>("#cx-form")!;
    const field = form.elements.namedItem("msg") as HTMLTextAreaElement;
    const sendBtn = root.querySelector<HTMLButtonElement>("#cx-send")!;
    const contextMenu = root.querySelector<HTMLElement>("#cx-context-menu")!;
    const renameModal = root.querySelector<HTMLElement>("#cx-rename-modal")!;
    const renameForm = root.querySelector<HTMLFormElement>("#cx-rename-form")!;
    const renameInput = root.querySelector<HTMLInputElement>("#cx-rename-input")!;
    const renameCancel = root.querySelector<HTMLButtonElement>("#cx-rename-cancel")!;
    const renameClose = root.querySelector<HTMLButtonElement>("#cx-rename-close")!;
    hideScrollbarWhenIdle(scroll);

    void isSuperAdmin().then((isSuper) => {
      if (isSuper) {
        const roleEl = root.querySelector("#cx-me-role");
        if (roleEl) roleEl.textContent = "Super Admin";
      }
    }).catch(() => {});

    const first = session.firstName || "there";
    const uid = auth?.currentUser?.uid ?? "";
    const active = (): Conversation | undefined => conversations.find((c) => c.id === activeId);
    let catalog: Catalog | null = null;
    if (uid) loadInto(readLocalChats(uid));

    const save = (convo: Conversation): void => {
      convo.updatedAt = Date.now();
      if (uid) saveChat(uid, toStored(convo));
    };

    const toBottom = (force = false): void => {
      const near = scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < 140;
      if (force || near) scroll.scrollTop = scroll.scrollHeight;
    };

    const messageEl = (who: "bot" | "you"): HTMLElement => {
      const el = document.createElement("article");
      el.className = `cx-msg cx-msg--${who}`;
      const name = document.createElement("span");
      name.className = "cx-who";
      name.innerHTML = who === "bot"
        ? `<span class="cx-who-icon">${icons.spark}</span><span class="cx-who-name">Daktarly Assistant</span>`
        : `<span class="cx-who-icon">${icons.user}</span><span class="cx-who-name">${esc(first)}</span>`;
      const body = document.createElement("div");
      body.className = "cx-body";
      el.append(name, body);
      return el;
    };

    const drawHistory = (): void => {
      history.innerHTML = [...conversations]
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .map(
          (c) =>
            `<li><button type="button" class="cx-item${c.id === activeId ? " is-active" : ""}" data-id="${c.id}">${esc(c.title)}</button></li>`,
        )
        .join("");
    };

    const guidanceNotice = `
      <div class="cx-guidance-card">
        <span class="cx-guidance-icon">${icons.shield}</span>
        <div class="cx-guidance-text">
          <strong>Health Guidance Notice</strong>
          <p>Daktarly Assistant provides health guidance, not formal diagnoses. In emergency, call <strong>999</strong>.</p>
        </div>
      </div>`;

    const drawThread = (): void => {
      const convo = active();
      title.textContent = convo?.title ?? "New chat";
      thread.innerHTML = "";
      if (!convo || convo.messages.length === 0) {
        thread.innerHTML = `
          ${guidanceNotice}
          <div class="cx-empty">
            <div class="cx-empty-icon">${icons.spark}</div>
            <h1 class="cx-hello">Hello, <span class="cx-name">${esc(first)}</span></h1>
            <p class="cx-sub">Tell me what symptoms you are experiencing, or pick a suggestion below:</p>
            <ul class="cx-suggest">${suggestions
              .map((s) => `<li><button type="button" class="chip cx-chip" data-prompt="${esc(s)}"><span class="cx-chip-icon">${icons.spark}</span><span>${esc(s)}</span></button></li>`)
              .join("")}</ul>
          </div>`;
        return;
      }
      const wrapEl = document.createElement("div");
      wrapEl.innerHTML = guidanceNotice;
      if (wrapEl.firstElementChild) thread.append(wrapEl.firstElementChild);
      for (const m of convo.messages) {
        const el = messageEl(m.who);
        el.querySelector(".cx-body")!.innerHTML = blocksHtml(m.blocks) + (m.who === "bot" ? doctorLinks(m.text, catalog) : "");
        thread.append(el);
      }
      toBottom(true);
    };

    const setStreaming = (on: boolean): void => {
      streaming = on;
      sendBtn.innerHTML = on ? stop : send;
      sendBtn.setAttribute("aria-label", on ? "Stop" : "Send");
      sendBtn.classList.toggle("is-stop", on);
    };

    // Asks the assistant (Gemini, through the server) and writes its reply into the page a few words at a time.
    const respond = async (convo: Conversation): Promise<void> => {
      const el = messageEl("bot");
      const body = el.querySelector<HTMLElement>(".cx-body")!;
      body.innerHTML = `<span class="cx-typing" aria-label="Daktarly is typing"><i></i><i></i><i></i></span>`;
      thread.append(el);
      toBottom(true);
      setStreaming(true);

      const controller = new AbortController();
      let blocks: Block[] = [];
      let shown: Block[] = [];
      let stopped = false;

      const done = (): void => {
        window.clearInterval(timer);
        cancel = null;
        setStreaming(false);
      };

      // Stop button (or leaving the chat): keep what has been written so far, if anything.
      cancel = () => {
        stopped = true;
        controller.abort();
        done();
        if (shown.length) {
          convo.messages.push({ who: "bot", blocks: shown, text: plainText(shown) });
          body.innerHTML = blocksHtml(shown);
          save(convo);
        } else el.remove();
      };

      const history = convo.messages.map((m) => ({ role: m.who === "you" ? ("user" as const) : ("model" as const), text: m.text }));
      // The doctors the assistant may suggest: the ones on Daktarly that fit what the patient has written.
      const cat = catalog ?? (await loadCatalog().catch(() => null));
      catalog = cat;
      const written = convo.messages.filter((m) => m.who === "you").slice(-3).map((m) => m.text).join(" ");
      const candidates: Candidate[] = cat
        ? doctorsForChat(session, cat, written, 12).map((d) => ({ name: d.name, specialty: d.specialty, hospital: d.hospital, area: d.area, fee: d.fee, experience: d.experience, rating: d.rating, reviews: d.reviews, treats: d.treats }))
        : [];
      let reply: string;
      try {
        reply = await askAssistant(history, profileContext(session), controller.signal, candidates);
      } catch (e) {
        if (stopped) return;
        done();
        const message = e instanceof AssistantError ? e.message : "Something went wrong. Please try again in a moment.";
        if (!(e instanceof AssistantError)) console.error("Chat failed:", e);
        body.innerHTML = `<p class="cx-error" role="alert">${esc(message)}</p>`;
        toBottom();
        return;
      }
      if (stopped) return;

      blocks = parseReply(reply);
      const totals = blocks.map((b) => (b.type === "ul" || b.type === "ol" ? b.items : [b.text]).map((t) => t.split(" ")));
      let bi = 0;
      let ii = 0;
      let wi = 0;

      timer = window.setInterval(() => {
        const b = blocks[bi];
        const words = totals[bi][ii];
        wi = Math.min(words.length, wi + 3 + Math.floor(Math.random() * 3));
        const text = words.slice(0, wi).join(" ");
        const current: Block = b.type === "ul" || b.type === "ol" ? { type: b.type, items: [...b.items.slice(0, ii), text] } : { ...b, text };
        shown = [...blocks.slice(0, bi), current];
        body.innerHTML = blocksHtml(shown);
        toBottom();

        if (wi < words.length) return;
        wi = 0;
        ii += 1;
        if (ii >= totals[bi].length) {
          ii = 0;
          bi += 1;
        }
        if (bi >= blocks.length) {
          done();
          convo.messages.push({ who: "bot", blocks, text: reply });
          body.innerHTML = blocksHtml(blocks) + doctorLinks(reply, catalog);
          save(convo);
          toBottom();
        }
      }, 40);
    };

    const submit = (text: string): void => {
      if (streaming) return;
      let convo = active();
      if (!convo) {
        convo = { id: newChatId(), title: text.length > 34 ? `${text.slice(0, 34).trimEnd()}…` : text, updatedAt: Date.now(), messages: [] };
        conversations.push(convo);
        activeId = convo.id;
        drawHistory();
        title.textContent = convo.title;
        thread.innerHTML = "";
      }
      convo.messages.push({ who: "you", blocks: textBlocks(text), text });
      save(convo);
      drawHistory();
      const el = messageEl("you");
      el.querySelector(".cx-body")!.innerHTML = blocksHtml(textBlocks(text));
      thread.querySelector(".cx-empty")?.remove();
      thread.append(el);
      toBottom(true);
      void respond(convo);
    };

    const resize = (): void => {
      field.style.height = "auto";
      field.style.height = `${Math.min(field.scrollHeight, 176)}px`;
    };

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      if (streaming) {
        cancel?.();
        return;
      }
      const text = field.value.trim();
      if (!text) return;
      field.value = "";
      resize();
      submit(text);
    });

    field.addEventListener("input", resize);
    resize();
    field.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        form.requestSubmit();
      }
    });

    thread.addEventListener("click", (e) => {
      const chip = (e.target as Element).closest<HTMLElement>("[data-prompt]");
      if (chip) submit(chip.dataset.prompt!);
    });

    const closeSide = (): void => {
      side.classList.remove("is-side-open");
      side.classList.remove("is-open");
    };
    const toggleSide = (e?: Event): void => {
      e?.stopPropagation();
      const open = side.classList.toggle("is-side-open");
      side.classList.toggle("is-open", open);
    };

    root.querySelector("#cx-toggle")?.addEventListener("click", toggleSide);
    root.querySelector("#cx-shade")?.addEventListener("click", closeSide);
    root.querySelector("#cx-side-close")?.addEventListener("click", closeSide);

    // Dismiss sidebar when clicking outside on mobile
    root.querySelector(".cx-main")?.addEventListener("click", (e) => {
      if (side.classList.contains("is-side-open") && !(e.target as Element).closest("#cx-toggle")) {
        closeSide();
      }
    });

    let targetConvoId: string | null = null;

    const hideContextMenu = (): void => {
      contextMenu.hidden = true;
      targetConvoId = null;
    };

    const showContextMenu = (convoId: string, clientX: number, clientY: number): void => {
      targetConvoId = convoId;
      contextMenu.hidden = false;
      const width = 160;
      const height = 90;
      let x = clientX;
      let y = clientY;
      if (x + width > window.innerWidth - 8) {
        x = Math.max(8, window.innerWidth - width - 8);
      }
      if (y + height > window.innerHeight - 8) {
        y = Math.max(8, window.innerHeight - height - 8);
      }
      contextMenu.style.left = `${x}px`;
      contextMenu.style.top = `${y}px`;
    };

    // Right-click context menu (Desktop)
    history.addEventListener("contextmenu", (e) => {
      const item = (e.target as Element).closest<HTMLElement>("[data-id]");
      if (!item) return;
      e.preventDefault();
      const id = item.dataset.id;
      if (id) {
        showContextMenu(id, e.clientX, e.clientY);
      }
    });

    // Mobile long-press (Hold ~450ms)
    let touchTimer = 0;
    let touchStartX = 0;
    let touchStartY = 0;
    let touchConvoId: string | null = null;

    history.addEventListener(
      "touchstart",
      (e) => {
        const item = (e.target as Element).closest<HTMLElement>("[data-id]");
        if (!item || e.touches.length !== 1) return;
        const touch = e.touches[0];
        touchStartX = touch.clientX;
        touchStartY = touch.clientY;
        touchConvoId = item.dataset.id ?? null;
        window.clearTimeout(touchTimer);
        touchTimer = window.setTimeout(() => {
          if (touchConvoId) {
            showContextMenu(touchConvoId, touchStartX, touchStartY);
          }
        }, 450);
      },
      { passive: true },
    );

    history.addEventListener(
      "touchmove",
      (e) => {
        if (!touchTimer) return;
        const touch = e.touches[0];
        if (Math.hypot(touch.clientX - touchStartX, touch.clientY - touchStartY) > 10) {
          window.clearTimeout(touchTimer);
          touchTimer = 0;
        }
      },
      { passive: true },
    );

    const cancelTouch = (): void => {
      window.clearTimeout(touchTimer);
      touchTimer = 0;
    };
    history.addEventListener("touchend", cancelTouch);
    history.addEventListener("touchcancel", cancelTouch);

    // Context menu actions: Rename and Delete
    contextMenu.addEventListener("click", (e) => {
      const btn = (e.target as Element).closest<HTMLButtonElement>("[data-action]");
      if (!btn || !targetConvoId) return;
      const action = btn.dataset.action;
      const currentId = targetConvoId;
      const convo = conversations.find((c) => c.id === currentId);
      hideContextMenu();
      if (!convo) return;

      if (action === "rename") {
        targetConvoId = convo.id;
        renameInput.value = convo.title;
        renameModal.hidden = false;
        window.setTimeout(() => {
          renameInput.focus();
          renameInput.select();
        }, 50);
      } else if (action === "delete") {
        if (!window.confirm("Delete this chat? It is removed from your account too.")) return;
        if (streaming && activeId === convo.id) cancel?.();
        if (uid) deleteChat(uid, convo.id);
        conversations.splice(0, conversations.length, ...conversations.filter((c) => c.id !== convo.id));
        if (activeId === convo.id) activeId = null;
        drawHistory();
        drawThread();
      }
    });

    const closeRename = (): void => {
      renameModal.hidden = true;
      targetConvoId = null;
    };

    renameCancel.addEventListener("click", closeRename);
    renameClose.addEventListener("click", closeRename);
    renameModal.addEventListener("click", (e) => {
      if (e.target === renameModal) closeRename();
    });

    renameForm.addEventListener("submit", (e) => {
      e.preventDefault();
      if (!targetConvoId) return;
      const convo = conversations.find((c) => c.id === targetConvoId);
      if (!convo) return;
      const newTitle = renameInput.value.trim();
      if (newTitle) {
        convo.title = newTitle;
        save(convo);
        drawHistory();
        if (activeId === convo.id) {
          title.textContent = convo.title;
        }
      }
      closeRename();
    });

    document.addEventListener("click", (e) => {
      if (!contextMenu.hidden && !(e.target as Element).closest("#cx-context-menu")) {
        hideContextMenu();
      }
    });

    const onKey = (e: KeyboardEvent): void => {
      if (e.key === "Escape") {
        if (!contextMenu.hidden) hideContextMenu();
        if (!renameModal.hidden) closeRename();
        if (side.classList.contains("is-side-open")) closeSide();
      }
    };
    window.addEventListener("keydown", onKey);

    root.querySelector("#cx-new")!.addEventListener("click", () => {
      if (streaming) cancel?.();
      activeId = null;
      drawHistory();
      drawThread();
      closeSide();
      field.focus();
    });

    history.addEventListener("click", (e) => {
      const item = (e.target as Element).closest<HTMLElement>("[data-id]");
      if (!item) return;
      if (streaming) cancel?.();
      activeId = item.dataset.id ?? null;
      drawHistory();
      drawThread();
      closeSide();
    });

    drawHistory();
    drawThread();

    // The doctors, so a doctor named in a saved reply can be shown as a link.
    void loadCatalog()
      .then((c) => {
        catalog = c;
        if (root.isConnected && !streaming && active()) drawThread();
      })
      .catch(() => undefined);

    // Chats saved in the account (for example from another device).
    if (uid) {
      void syncChats(uid)
        .then((list) => {
          if (!root.isConnected || streaming) return;
          loadInto(list);
          drawHistory();
          drawThread();
        })
        .catch((e) => console.warn("Could not load the saved chats:", e));
    }
  };

  paint();
  window.addEventListener("daktarly-auth", paint);
  return () => {
    cancel?.();
    window.clearInterval(timer);
    window.removeEventListener("daktarly-auth", paint);
    document.body.classList.remove("is-chat-app");
  };
};
