import type { Catalog } from "../catalog";
import type { Profile } from "../auth";
import { recommend } from "../recommend";
import type { Summary } from "../reviews";
import { clinicCard } from "./clinicCard";
import { doctorCard, esc } from "./doctorCard";

// "Recommended for you": doctors and hospitals that fit the patient's health answers.
// Used on the signed-in home page and on the Doctors page.
export const renderReco = (session: Profile, catalog: Catalog, ratings: Map<string, Summary> = new Map()): string => {
  const result = recommend(session, catalog);
  if (!result) {
    return `<div class="wrap"><div class="dr-results-head"><h2>Recommended for you</h2></div>
      <p class="reco-note">Answer a few questions about your health and Daktarly will recommend doctors and hospitals for you. <a class="text-link" href="#/profile">Answer the questions</a></p></div>`;
  }
  return `
<div class="wrap">
  <div class="dr-results-head">
    <h2>Recommended for you</h2>
    <p><a class="text-link" href="#/profile">Update my health answers</a></p>
  </div>
  <p class="reco-note">Based on your answers: <strong>${esc(result.focus.join(", "))}</strong>. These are suggestions, not a diagnosis. In an emergency, go to the nearest hospital or call 999.</p>
  <div class="dr-grid">${result.doctors.map((r) => doctorCard(r.doctor, r.why)).join("")}</div>
  ${
    result.hospitals.length
      ? `<h3 class="reco-sub">Hospitals for you</h3>
  <div class="cl-grid">${result.hospitals
    .map((h) =>
      clinicCard(
        h.clinic,
        `${h.doctors.length} matching ${h.doctors.length === 1 ? "doctor" : "doctors"} · ${[...new Set(h.doctors.map((d) => d.specialty))].join(", ")}`,
        ratings.get(h.clinic.id),
      ),
    )
    .join("")}</div>`
      : ""
  }
</div>`;
};
