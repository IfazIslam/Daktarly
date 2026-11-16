// Copies the sample doctors and clinics into Firestore. Run it with:  npm run seed
//
// It needs a service account key (this is private, like a password; it is in .gitignore):
//   Firebase console > Project settings > Service accounts > Generate new private key
//   Save the file in the project folder as "serviceAccountKey.json".
//
// It is safe to run again: documents are overwritten by id, nothing else is deleted.

import { existsSync, readFileSync } from "node:fs";
import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { doctors } from "../src/doctorsData";
import { clinics } from "../src/clinicsData";

const keyPath = process.env.GOOGLE_APPLICATION_CREDENTIALS ?? "serviceAccountKey.json";

if (!existsSync(keyPath)) {
  console.error(`Could not find "${keyPath}".`);
  console.error("Download it from Firebase console > Project settings > Service accounts > Generate new private key,");
  console.error('and save it in the project folder as "serviceAccountKey.json".');
  process.exit(1);
}

initializeApp({ credential: cert(JSON.parse(readFileSync(keyPath, "utf8"))) });
const store = getFirestore();

const write = async (name: string, items: { id: string }[]): Promise<void> => {
  // A batch holds at most 500 writes; we have far fewer.
  const batch = store.batch();
  for (const { id, ...data } of items) {
    // Firestore does not accept undefined values.
    const clean = Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined));
    batch.set(store.collection(name).doc(id), clean);
  }
  await batch.commit();
  console.log(`Wrote ${items.length} documents to "${name}".`);
};

await write("clinics", clinics);
await write("doctors", doctors);
console.log("Done. Refresh the website to see the data from Firestore.");
