import { displayName, getSession, isStaff } from "../auth";

// The home of an approved doctor or hospital admin. The patient list, check in and check out, and the
// hospital's list of doctors are built on top of this page next.

const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const renderStaff = (): string => {
  const s = getSession();
  if (!s || !isStaff(s)) return `<div class="wrap"><header class="doc-hero"><h1>Admin panel</h1><p class="lead">Please log in with your admin username.</p></header></div>`;
  const hospital = s.role === "hospital_admin";
  return `
<div class="wrap">
  <header class="doc-hero">
    <h1>${hospital ? "Hospital admin panel" : "Doctor admin panel"}</h1>
    <p class="lead">Welcome, ${esc(displayName(s))}. Your application was approved and your account is ready.</p>
  </header>
  <div class="adm-box">
    <section class="adm-card">
      <h2>Your account</h2>
      <dl class="adm-list">
        <div class="adm-row"><dt>Account type</dt><dd>${hospital ? "Hospital or clinic admin" : "Doctor admin"}</dd></div>
        <div class="adm-row"><dt>Contact person</dt><dd>${esc(displayName(s))}</dd></div>
        <div class="adm-row"><dt>Email on file</dt><dd>${esc(s.email)}</dd></div>
      </dl>
    </section>
    <section class="adm-card">
      <h2>${hospital ? "Doctors at your hospital" : "Patients and appointments"}</h2>
      <p class="adm-note">${hospital ? "The list of doctors registered to your hospital" : "Your patient list, check in and check out"} is being built and will appear here.</p>
    </section>
  </div>
</div>`;
};

export const initStaff = (): (() => void) => () => undefined;
