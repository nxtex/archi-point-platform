import { collection, doc, setDoc, writeBatch, type Firestore } from "firebase/firestore";

import { toMinutes } from "@/data/rules";
import { commitWrite, listOrganizationUsers, listSettings } from "@/lib/firestoreData";
import { resolveEmployeeUserId } from "@/lib/presence";
import { readSettings } from "@/lib/settings";

export type NotificationKind = "retard" | "absence" | "anomalie" | "import" | "erreur" | "conge";
export type NotificationSeverity = "info" | "warning" | "critical" | "success";

export interface NotificationPayload {
  type: NotificationKind;
  severity: NotificationSeverity;
  title: string;
  detail: string;
  entityType?: string | null;
  entityId?: string | null;
}

/**
 * Crée une notification par destinataire. Un échec ne doit jamais faire échouer l'action
 * qui l'a déclenchée (dépôt de congé, pointage…) : il est seulement journalisé.
 */
export async function sendNotifications(db: Firestore, organizationId: string, actorUid: string, recipientUids: string[], payload: NotificationPayload): Promise<void> {
  const recipients = [...new Set(recipientUids.filter(Boolean))];
  if (!recipients.length) return;
  try {
    await Promise.all(
      recipients.map((recipientUid) => {
        const ref = doc(collection(db, "notifications"));
        return commitWrite(
          setDoc(ref, {
            organizationId,
            recipientUid,
            createdByUid: actorUid,
            type: payload.type,
            severity: payload.severity,
            title: payload.title,
            detail: payload.detail,
            createdAt: new Date().toISOString(),
            readAt: null,
            entityType: payload.entityType ?? null,
            entityId: payload.entityId ?? null,
          }),
          `create notifications/${ref.id}`,
        );
      }),
    );
  } catch (error) {
    console.error("ArchiPoint: notification non envoyée.", error);
  }
}

/** Direction et RH de l'organisation (hors auteur de l'action). */
async function hrRecipients(db: Firestore, organizationId: string, exceptUid: string): Promise<string[]> {
  try {
    const users = await listOrganizationUsers(db, organizationId);
    return users.filter((member) => (member.role === "Direction" || member.role === "RH") && member.id !== exceptUid).map((member) => member.id);
  } catch (error) {
    console.error("ArchiPoint: destinataires RH introuvables.", error);
    return [];
  }
}

export async function notifyHr(db: Firestore, organizationId: string, actorUid: string, payload: NotificationPayload): Promise<void> {
  await sendNotifications(db, organizationId, actorUid, await hrRecipients(db, organizationId, actorUid), payload);
}

/** Notifie le compte lié à un collaborateur (compte connu, sinon recherché par employeeId). */
export async function notifyEmployee(db: Firestore, organizationId: string, actorUid: string, employeeId: string, knownUserId: string | null | undefined, payload: NotificationPayload): Promise<void> {
  let userId = knownUserId || "";
  if (!userId) {
    try { userId = (await resolveEmployeeUserId(db, organizationId, employeeId)) ?? ""; } catch { userId = ""; }
  }
  if (!userId || userId === actorUid) return;
  await sendNotifications(db, organizationId, actorUid, [userId], payload);
}

/** Prévient les RH quand une arrivée dépasse l'heure de début + la tolérance définies dans les paramètres. */
export async function notifyLateCheckIn(db: Firestore, organizationId: string, input: { uid: string; employeeName: string; checkIn: string; date: string }): Promise<void> {
  try {
    const settings = (await listSettings(db, organizationId)) ?? readSettings();
    const start = toMinutes(settings.startAt);
    const arrival = toMinutes(input.checkIn);
    if (start == null || arrival == null) return;
    const late = arrival - start;
    if (late <= settings.toleranceMinutes) return;
    await notifyHr(db, organizationId, input.uid, {
      type: "retard",
      severity: "warning",
      title: `Retard : ${input.employeeName}`,
      detail: `Arrivée à ${input.checkIn} le ${input.date}, soit ${late} min après ${settings.startAt}.`,
      entityType: "attendances",
    });
  } catch (error) {
    console.error("ArchiPoint: alerte de retard non envoyée.", error);
  }
}

/** Marque des notifications comme lues (ou non lues). Seul readAt est modifié. */
export async function markNotificationsRead(db: Firestore, ids: string[], read: boolean): Promise<void> {
  const readAt = read ? new Date().toISOString() : null;
  for (let index = 0; index < ids.length; index += 400) {
    const batch = writeBatch(db);
    ids.slice(index, index + 400).forEach((id) => batch.update(doc(db, "notifications", id), { readAt }));
    await commitWrite(batch.commit(), "update notifications");
  }
}
