import { getSession } from "../auth";
import { myAppointments } from "../booking";
import type { Appointment } from "../booking";
import { deleteReview, eligibleVisit, loadReviews, MAX_COMMENT, pinMine, postReview, reviewId, summarise } from "../reviews";
import type { Review, Summary, Target } from "../reviews";
import { esc } from "./doctorCard";
import { refreshCatalog } from "../catalog";

export const stars = (n: number): string => {
  const filled = Math.round(n);
  return `<span class="stars" role="img" aria-label="${n.toFixed(1)} out of 5">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= filled ? "on" : ""}">★</i>`).join("")}</span>`;
};

export const renderReviews = (title = "Reviews"): string => `
<section class="pf-block rv" id="rv-root">
  <h2>${title}</h2>
  <div id="rv-body"><p class="rv-empty">Loading reviews…</p></div>
</section>`;

interface Options {
  type: Target;
  id: string;
  name: string; // shown in the notes, e.g. "Dr. Nusrat Jahan"
  onSummary?: (s: Summary) => void;
}

const day = (d: Date): string => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

const reviewItem = (r: Review, mine: boolean): string => `
<article class="rv-item">
  <span class="avatar avatar--sm" aria-hidden="true">${esc((r.authorName[0] ?? "?").toUpperCase())}</span>
  <div class="rv-main">
    <p class="rv-head"><strong>${esc(r.authorName)}</strong><em>Verified visit</em></p>
    <p class="rv-meta">${stars(r.rating)}<time>${day(r.createdAt)}</time></p>
    ${r.comment ? `<p class="rv-text">${esc(r.comment)}</p>` : ""}
    ${mine ? `<button class="link-btn" type="button" data-del="${esc(r.id)}">Delete my review</button>` : ""}
  </div>
</article>`;

// Custom scrolling list: themed scrollbar that shows while scrolling, soft fades at the edges that appear
// only when there is more to scroll, and reviews that glide in as they come into view.
const initScroll = (box: HTMLElement | null): void => {
  if (!box) return;
  let timer = 0;
  const edges = (): void => {
    box.classList.toggle("has-top", box.scrollTop > 4);
    box.classList.toggle("has-bottom", box.scrollTop + box.clientHeight < box.scrollHeight - 4);
  };
  box.addEventListener(
    "scroll",
    () => {
      box.classList.add("is-scrolling");
      window.clearTimeout(timer);
      timer = window.setTimeout(() => box.classList.remove("is-scrolling"), 900);
      edges();
    },
    { passive: true },
  );
  const items = box.querySelectorAll<HTMLElement>(".rv-item");
  if ("IntersectionObserver" in window) {
    const seen = new IntersectionObserver(
      (entries) => entries.forEach((en) => en.isIntersecting && (en.target.classList.add("is-in"), seen.unobserve(en.target))),
      { root: box, threshold: 0.15 },
    );
    items.forEach((i) => seen.observe(i));
  } else items.forEach((i) => i.classList.add("is-in"));
  edges();
};

export const initReviews = (root: HTMLElement, o: Options): void => {
  const body = root.querySelector<HTMLElement>("#rv-body")!;
  const noun = o.type === "doctor" ? "doctor" : "hospital";

  const composer = (reviews: Review[], appointments: Appointment[]): string => {
    const session = getSession();
    if (!session) {
      return `<p class="rv-note">Only patients who have been checked in by this ${noun} can write a review. <a class="text-link" href="#/login">Log in</a> to see if you can review this ${noun}.</p>`;
    }
    const visit = eligibleVisit(o.type, o.id, appointments, reviews);
    if (!visit) {
      const reviewed = reviews.some((r) => appointments.some((a) => r.id === reviewId(a.id, o.type)));
      return `<p class="rv-note">${reviewed ? "Thank you for your review." : `You can write a review once you have been checked in at this ${noun}. Until then you can read what other patients say.`}</p>`;
    }
    return `
<form class="rv-form" id="rv-form" data-visit="${esc(visit.id)}">
  <p class="rv-form-title">Write a review <span>for your visit on ${esc(visit.date)}</span></p>
  <div class="rv-pick" role="radiogroup" aria-label="Your rating">
    ${[5, 4, 3, 2, 1].map((i) => `<input type="radio" name="rating" id="rv-r${i}" value="${i}" /><label for="rv-r${i}" title="${i} ${i === 1 ? "star" : "stars"}"><span class="sr">${i} stars</span>★</label>`).join("")}
  </div>
  <textarea name="comment" rows="3" maxlength="${MAX_COMMENT}" placeholder="What was your visit like? (optional)" aria-label="Your review"></textarea>
  <p class="auth-msg" id="rv-msg" role="alert"></p>
  <button class="btn btn--solid btn--plain" type="submit"><span class="btn-inner"><span class="btn-text">Post review</span></span></button>
</form>`;
  };

  const paint = (reviews: Review[], appointments: Appointment[]): void => {
    const s = summarise(reviews);
    const uid = getSession()?.uid;
    body.innerHTML = `
      <p class="rv-sum">${
        s.count
          ? `${stars(s.average)}<strong>${s.average.toFixed(1)}</strong><span>${s.count} ${s.count === 1 ? "review" : "reviews"}</span>`
          : `<span>No reviews yet</span>`
      }</p>
      ${composer(reviews, appointments)}
      <div class="rv-scroll"><div class="rv-list">${pinMine(reviews, uid).map((r) => reviewItem(r, r.authorId === uid)).join("")}</div></div>`;
    initScroll(body.querySelector<HTMLElement>(".rv-scroll"));
    o.onSummary?.(s);
  };

  const load = async (): Promise<void> => {
    try {
      const signedIn = Boolean(getSession());
      const [reviews, appointments] = await Promise.all([loadReviews(o.type, o.id), signedIn ? myAppointments().catch(() => []) : Promise.resolve([])]);
      if (!root.isConnected) return;
      paint(reviews, appointments);
    } catch (e) {
      console.warn("Could not load reviews:", e);
      body.innerHTML = `<p class="rv-empty">Reviews could not be loaded right now.</p>`;
    }
  };

  body.addEventListener("input", (e) => {
    const t = e.target as HTMLElement;
    if (t.closest("#rv-form")) body.querySelector<HTMLElement>("#rv-msg")!.textContent = "";
  });

  body.addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.target as HTMLFormElement;
    const rating = Number(new FormData(form).get("rating") ?? 0);
    const comment = String(new FormData(form).get("comment") ?? "");
    const msg = form.querySelector<HTMLElement>("#rv-msg")!;
    if (!rating) return void (msg.textContent = "Please choose a star rating.");
    const appointment = (await myAppointments()).find((a) => a.id === form.dataset.visit);
    if (!appointment) return void (msg.textContent = "We could not find that visit.");
    const button = form.querySelector<HTMLButtonElement>("button[type=submit]")!;
    button.disabled = true;
    try {
      await postReview(o.type, o.id, appointment, rating, comment);
      refreshCatalog(); // so the doctor cards show the new rating
      await load();
    } catch (err) {
      console.error(err);
      msg.textContent = "Your review could not be posted. Please try again.";
      button.disabled = false;
    }
  });

  body.addEventListener("click", async (e) => {
    const del = (e.target as Element).closest<HTMLElement>("[data-del]");
    if (!del) return;
    del.setAttribute("disabled", "");
    try {
      await deleteReview(del.dataset.del!);
      refreshCatalog();
      await load();
    } catch (err) {
      console.error("Could not delete review:", err);
      del.removeAttribute("disabled");
      const message = document.createElement("p");
      message.className = "rv-note";
      message.setAttribute("role", "alert");
      message.textContent = "Your review could not be deleted. Please check your connection and try again. If this continues, the review permissions may need to be published in Firebase.";
      del.insertAdjacentElement("afterend", message);
    }
  });

  void load();
};
