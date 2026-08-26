import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

/**
 * Seed Firestore from the existing application dataset.
 * Run only when FIREBASE_SERVICE_ACCOUNT_JSON is available.
 */
function getServiceAccount() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON is required");
  return JSON.parse(raw);
}

const account = getServiceAccount();
initializeApp({ credential: cert(account) });
const db = getFirestore();

const organizationId = process.env.ARCHIPOINT_ORGANIZATION_ID || "archipoint";

async function seedCollection(name: string, items: Array<Record<string, unknown>>) {
  const batch = db.batch();
  for (const item of items) {
    const id = String(item.id);
    const ref = db.collection(name).doc(id);
    batch.set(ref, { ...item, organizationId }, { merge: true });
  }
  await batch.commit();
  console.log(`${name}: ${items.length} documents`);
}

async function main() {
  // This script intentionally expects a generated JSON export instead of importing browser-only demo.ts.
  // The first migration can be populated by export-existing-data.ts, then re-run safely because writes are merge/upsert.
  const datasets = {
    projects: JSON.parse(process.env.ARCHIPOINT_PROJECTS_JSON || "[]"),
    sites: JSON.parse(process.env.ARCHIPOINT_SITES_JSON || "[]"),
    tasks: JSON.parse(process.env.ARCHIPOINT_TASKS_JSON || "[]"),
    events: JSON.parse(process.env.ARCHIPOINT_EVENTS_JSON || "[]"),
    employees: JSON.parse(process.env.ARCHIPOINT_EMPLOYEES_JSON || "[]"),
  } as Record<string, Array<Record<string, unknown>>>;

  for (const [name, items] of Object.entries(datasets)) await seedCollection(name, items);
  console.log(`Seed complete for organization ${organizationId}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
