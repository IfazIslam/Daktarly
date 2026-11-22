import {
  createUserWithEmailAndPassword,
  deleteUser,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from "firebase/auth";
import type { User } from "firebase/auth";
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import { auth, db, firebaseConfigured } from "./firebase";
import { isCloudinaryUrl } from "./cloudinary";
import { cleanHealth } from "./health";
import type { Health } from "./health";

// Accounts use Firebase Authentication (email and password, and Google). Each patient's details are stored
// in Firestore at users/{uid}. Only that person can read or change their own document (see firestore.rules).

export interface Profile {
  uid: string;
  firstName: string;
  lastName: string;
  email: string;
  dob: string; // ISO date, YYYY-MM-DD
  sex: string;
  photo: string; // data URL, or "" for none
  cover?: string;
  health: Health | null;
  role: string;
  clinicId?: string;
  doctorId?: string;
  emailVerified: boolean;
}

// Details the person can change. The email address and the role cannot be changed here.
export type ProfileChanges = Partial<Pick<Profile, "firstName" | "lastName" | "dob" | "sex" | "photo" | "cover" | "health">>;

// Someone who signed in (for example with Google) but has not given their details yet.
export interface PendingUser {
  email: string;
  displayName: string;
}

export type SignInResult = "signed-in" | "needs-profile" | "cancelled" | "redirecting";

const pad = (n: number): string => String(n).padStart(2, "0");

export const toISO = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// Parses YYYY-MM-DD as a local date (no time zone shifting).
export const parseISO = (iso: string): Date | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
};

export const ageFromDob = (iso: string): number | null => {
  const dob = parseISO(iso);
  if (!dob) return null;
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  if (now.getMonth() < dob.getMonth() || (now.getMonth() === dob.getMonth() && now.getDate() < dob.getDate())) age -= 1;
  return age < 0 ? null : age;
};

export const displayName = (p: Profile): string => `${p.firstName} ${p.lastName}`.trim();

// Approved doctors and hospitals log in with a username. Behind the scenes it is a normal Firebase account with
// a made-up address, so a username maps to the same address every time. Their details are in staff/{uid}.
export const STAFF_DOMAIN = "staff.daktarly.invalid";
export const staffEmail = (username: string): string => `${username.trim().toLowerCase()}@${STAFF_DOMAIN}`;
export const isStaff = (p: Profile | null): boolean => p?.role === "doctor_admin" || p?.role === "hospital_admin";

export const splitName = (full: string): { firstName: string; lastName: string } => {
  const [firstName = "", ...rest] = full.split(/\s+/).filter(Boolean);
  return { firstName, lastName: rest.join(" ") };
};

export const passwordProblem = (password: string): string =>
  password.length >= 8 && /[A-Za-z]/.test(password) && /\d/.test(password)
    ? ""
    : "Your password needs at least 8 characters, with a letter and a number.";

// ---------- State ----------

let current: Profile | null = null;
let pending: PendingUser | null = null;
let ready = false;
let busy = false; // true while sign up, log in or Google sign in is working; it syncs the state itself

const announce = (): void => {
  window.dispatchEvent(new CustomEvent("daktarly-auth"));
};

export const getSession = (): Profile | null => current;
export const getPending = (): PendingUser | null => pending;
export const isAuthReady = (): boolean => ready;

const need = (): { auth: NonNullable<typeof auth>; db: NonNullable<typeof db> } => {
  if (!auth || !db || !firebaseConfigured) {
    throw new Error("Daktarly is not connected to Firebase yet. Check that the .env file is filled in, then restart the site.");
  }
  return { auth, db };
};

const fromDoc = (user: User, data: Record<string, unknown>): Profile => {
  const text = (k: string): string => (typeof data[k] === "string" ? (data[k] as string) : "");
  let photo = text("photo");
  if (!photo) {
    try {
      photo = localStorage.getItem(`daktarly_patient_photo_${user.uid}`) || "";
    } catch {}
  }
  let cover = text("cover");
  if (!cover) {
    try {
      cover = localStorage.getItem(`patient_cover_${user.uid}`) || "";
    } catch {}
  } else {
    try {
      localStorage.setItem(`patient_cover_${user.uid}`, cover);
    } catch {}
  }
  return {
    uid: user.uid,
    firstName: text("firstName"),
    lastName: text("lastName"),
    email: user.email ?? text("email"),
    dob: text("dob"),
    sex: text("sex"),
    photo,
    cover,
    health: cleanHealth(data.health),
    role: text("role") || "patient",
    emailVerified: user.emailVerified,
  };
};

// A doctor or hospital admin: the staff record stands in for the patient profile.
const fromStaff = (user: User, data: Record<string, unknown>): Profile => {
  const text = (k: string): string => (typeof data[k] === "string" ? (data[k] as string) : "");
  const names = splitName(text("contact") || text("name"));
  const isHospital = text("role") === "hospital_admin" || text("role") === "hospital" || text("role") === "clinic" || Boolean(data.clinicId);
  const role = isHospital ? "hospital_admin" : "doctor_admin";
  let photo = text("photo");
  if (!photo) {
    try {
      photo =
        (role === "hospital_admin"
          ? localStorage.getItem(`daktarly_clinic_photo_${user.uid}`)
          : localStorage.getItem(`daktarly_doctor_photo_${user.uid}`)) || "";
    } catch {}
  }
  return {
    uid: user.uid,
    firstName: names.firstName,
    lastName: names.lastName,
    email: text("email"),
    dob: "",
    sex: "",
    photo,
    health: null,
    role,
    clinicId: text("clinicId"),
    doctorId: text("doctorId"),
    emailVerified: true,
  };
};

// Loads the signed-in person's profile from Firestore and updates the state.
const sync = async (user: User | null): Promise<void> => {
  if (!user) {
    current = null;
    pending = null;
    announce();
    return;
  }
  const { db: store } = need();
  const snap = await getDoc(doc(store, "users", user.uid));
  if (snap.exists()) {
    current = fromDoc(user, snap.data());
    if (current.photo) {
      try {
        localStorage.setItem(`daktarly_patient_photo_${user.uid}`, current.photo);
      } catch {}
    }
    pending = null;
  } else {
    const staff = await getDoc(doc(store, "staff", user.uid));
    if (staff.exists()) {
      const sData = staff.data();
      let photo = typeof sData.photo === "string" ? sData.photo : "";
      if (!photo) {
        if (sData.role === "hospital_admin" && typeof sData.clinicId === "string" && sData.clinicId) {
          const cSnap = await getDoc(doc(store, "clinics", sData.clinicId)).catch(() => null);
          if (cSnap?.exists() && typeof cSnap.data().photo === "string") photo = cSnap.data().photo;
        } else if (typeof sData.doctorId === "string" && sData.doctorId) {
          const dSnap = await getDoc(doc(store, "doctors", sData.doctorId)).catch(() => null);
          if (dSnap?.exists() && typeof dSnap.data().photo === "string") photo = dSnap.data().photo;
        }
      }
      current = fromStaff(user, { ...sData, photo: photo || sData.photo });
      if (photo) {
        const key = sData.role === "hospital_admin" ? `daktarly_clinic_photo_${user.uid}` : `daktarly_doctor_photo_${user.uid}`;
        try {
          localStorage.setItem(key, photo);
        } catch {}
      }
      pending = null;
    } else {
      current = null;
      pending = { email: user.email ?? "", displayName: user.displayName ?? "" };
    }
  }
  announce();
};

// Call once when the site starts. Resolves when we know whether someone is already signed in.
export const startAuth = async (): Promise<void> => {
  const firebaseAuth = auth;
  if (!firebaseAuth) {
    console.error("Firebase is not configured: fill in the .env file (see .env.example).");
    ready = true;
    return;
  }

  // 1. If returning from a Google redirect sign-in, inspect and sync the credential before completing startup
  try {
    const cred = await getRedirectResult(firebaseAuth);
    if (cred?.user) {
      await sync(cred.user);
    }
  } catch (e) {
    console.warn("Google redirect check:", e);
  }

  // 2. Wait for initial auth state verification from Firebase
  return new Promise((resolve) => {
    let resolved = false;
    const done = (): void => {
      if (resolved) return;
      resolved = true;
      ready = true;
      resolve();
    };

    // Do not leave the page blank for long if Firebase cannot be reached.
    const timeout = window.setTimeout(done, 6000);
    let first = true;
    onAuthStateChanged(firebaseAuth, (user) => {
      if (busy) return;
      sync(user)
        .catch((e) => {
          console.error("Could not load the profile:", e);
          current = null;
          pending = null;
        })
        .finally(() => {
          if (first) {
            first = false;
            window.clearTimeout(timeout);
            done();
          }
        });
    });
  });
};

// Runs an account action while keeping the automatic listener out of the way.
const exclusive = async <T>(action: () => Promise<T>): Promise<T> => {
  busy = true;
  try {
    return await action();
  } finally {
    busy = false;
  }
};

// ---------- Actions ----------

export interface Details {
  firstName: string;
  lastName: string;
  dob: string;
  sex: string;
  health: Health;
}

const profileDocument = (user: User, d: Details): Record<string, unknown> => ({
  firstName: d.firstName,
  lastName: d.lastName,
  email: user.email ?? "",
  dob: d.dob,
  sex: d.sex,
  photo: "",
  health: d.health,
  role: "patient",
  createdAt: serverTimestamp(),
  updatedAt: serverTimestamp(),
});

export const register = (email: string, password: string, d: Details): Promise<void> =>
  exclusive(async () => {
    const { auth: a, db: store } = need();
    const cred = await createUserWithEmailAndPassword(a, email, password);
    try {
      await setDoc(doc(store, "users", cred.user.uid), profileDocument(cred.user, d));
    } catch (e) {
      // Do not leave an account without details behind: remove it so the person can try again.
      await deleteUser(cred.user).catch(() => undefined);
      throw e;
    }
    sendEmailVerification(cred.user).catch(() => undefined);
    await sync(cred.user);
  });

export const signIn = (email: string, password: string): Promise<SignInResult> =>
  exclusive(async () => {
    const { auth: a } = need();
    const cred = await signInWithEmailAndPassword(a, email, password);
    await sync(cred.user);
    return current ? "signed-in" : "needs-profile";
  });

// Log in with an admin username (doctor or hospital) and the password the person chose.
export const signInStaff = (username: string, password: string): Promise<SignInResult> =>
  exclusive(async () => {
    const { auth: a } = need();
    const cred = await signInWithEmailAndPassword(a, staffEmail(username), password);
    await sync(cred.user);
    if (!current) {
      await signOut(a);
      throw new Error("Daktarly could not find this staff account. Please contact Daktarly.");
    }
    return "signed-in" as SignInResult;
  });

export const signInWithGoogle = (): Promise<SignInResult> =>
  exclusive(async (): Promise<SignInResult> => {
    const { auth: a } = need();
    try {
      const cred = await signInWithPopup(a, new GoogleAuthProvider());
      await sync(cred.user);
      return current ? "signed-in" : "needs-profile";
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") return "cancelled";
      if (code === "auth/popup-blocked" || code === "auth/operation-not-supported-in-this-environment") {
        console.warn("Popup blocked by browser. Automatically falling back to full-page redirect...");
        try {
          await signInWithRedirect(a, new GoogleAuthProvider());
          return "redirecting";
        } catch (redirectErr) {
          throw e;
        }
      }
      throw e;
    }
  });

// Saves the details of someone who signed in without a profile (for example with Google).
export const completeProfile = (d: Details): Promise<void> =>
  exclusive(async () => {
    const { auth: a, db: store } = need();
    const user = a.currentUser;
    if (!user) throw new Error("Daktarly could not find your sign in. Please log in again.");
    await setDoc(doc(store, "users", user.uid), profileDocument(user, d));
    await sync(user);
  });

export const resendVerification = async (): Promise<void> => {
  const { auth: a } = need();
  if (a.currentUser) await sendEmailVerification(a.currentUser);
};

export const updateProfile = async (changes: ProfileChanges): Promise<Profile> => {
  const { auth: a, db: store } = need();
  const user = a.currentUser;
  if (!user || !current) throw new Error("Please log in again to change your profile.");
  // A picture saved straight in the profile before Cloudinary was added is not a Cloudinary link, which the
  // rules do not accept any more. It is cleared the next time the profile is saved.
  const next: ProfileChanges = { ...changes };
  if (next.photo === undefined && current.photo && !isCloudinaryUrl(current.photo)) next.photo = "";
  await updateDoc(doc(store, "users", user.uid), { ...next, updatedAt: serverTimestamp() });
  current = { ...current, ...next };
  announce();
  return current;
};

export const logout = async (): Promise<void> => {
  if (auth) await signOut(auth);
  current = null;
  pending = null;
  announce();
};

export const friendlyError = (e: unknown): string => {
  const code = (e as { code?: string } | null)?.code ?? "";
  switch (code) {
    case "auth/invalid-credential":
    case "auth/invalid-login-credentials":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Incorrect email or password.";
    case "auth/email-already-in-use":
      return "An account with this email already exists. Try logging in instead.";
    case "auth/weak-password":
      return "Please choose a stronger password.";
    case "auth/invalid-email":
      return "Please enter a valid email address.";
    case "auth/too-many-requests":
      return "Too many attempts. Please wait a few minutes and try again.";
    case "auth/network-request-failed":
      return "Could not reach the server. Please check your internet connection.";
    case "auth/popup-blocked":
      return "Your browser blocked the Google window. Please click the pop-up or shield icon on the address bar, select 'Always allow', and try again.";
    case "auth/account-exists-with-different-credential":
      return "This email is already registered with a password. Please log in with your password.";
    case "auth/operation-not-allowed":
      return "This way of signing in is not turned on yet.";
    case "auth/unauthorized-domain":
      return "This website address is not allowed to sign in yet. Add it under Authentication > Settings > Authorized domains.";
    case "permission-denied":
      return "The database refused this request. Check that the Firestore rules have been published.";
    default:
      if (e instanceof Error && e.message.startsWith("Daktarly")) return e.message;
      console.error(e);
      return "Something went wrong. Please try again.";
  }
};
