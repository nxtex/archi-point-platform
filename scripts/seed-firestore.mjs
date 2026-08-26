import { initializeApp, cert, getApps } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON is required");

const serviceAccount = JSON.parse(raw);
if (!getApps().length) initializeApp({ credential: cert(serviceAccount) });
const db = getFirestore();
const organizationId = process.env.ARCHIPOINT_ORGANIZATION_ID || "archipoint";

async function seedCollection(name, items) {
  const batch = db.batch();
  for (const item of items) {
    if (!item?.id) continue;
    batch.set(db.collection(name).doc(String(item.id)), { ...item, organizationId }, { merge: true });
  }
  await batch.commit();
  console.log(`${name}: ${items.length} documents`);
}

const sources = {
  projects: process.env.ARCHIPOINT_PROJECTS_JSON,
  sites: process.env.ARCHIPOINT_SITES_JSON,
  tasks: process.env.ARCHIPOINT_TASKS_JSON,
  events: process.env.ARCHIPOINT_EVENTS_JSON,
  employees: process.env.ARCHIPOINT_EMPLOYEES_JSON,
  attendances: process.env.ARCHIPOINT_ATTENDANCES_JSON,
};

for (const [name, rawJson] of Object.entries(sources)) {
  const items = rawJson ? JSON.parse(rawJson) : [];
  if (Array.isArray(items) && items.length) await seedCollection(name, items);
}

console.log(`Firestore seed complete for organization ${organizationId}`);
