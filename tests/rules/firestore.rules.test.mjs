// Tests des règles Firestore (émulateur). Lancer : bun run test:rules (Java requis).
// Chaque test décrit un accès AUTORISÉ ou INTERDIT pour un rôle donné.
import { readFileSync } from "node:fs";
import { after, before, beforeEach, describe, it } from "node:test";
import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";

const ORG = "org1";
const OFFICE = { lat: 36.749722, lng: 3.038333 };
const SITE = { lat: 36.75, lng: 3.04 };
const today = () => new Date().toISOString().slice(0, 10);
const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);

let env;
const as = (uid) => env.authenticatedContext(uid).firestore();

const USERS = {
  direction: { role: "Direction", employeeId: "e-dir" },
  rh: { role: "RH", employeeId: "e-rh" },
  cdp: { role: "Chef de projet", employeeId: "e-cdp" },
  emp: { role: "Employé", employeeId: "e-emp" },
  emp2: { role: "Employé", employeeId: "e-emp2" },
  lecteur: { role: "Consultation", employeeId: "e-lec" },
};

async function seed() {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const [uid, u] of Object.entries(USERS)) await db.doc(`users/${uid}`).set({ ...u, organizationId: ORG, displayName: uid });
    await db.doc("users/etranger").set({ role: "Direction", employeeId: "e-x", organizationId: "org2" });
    await db.doc("sites/s1").set({ organizationId: ORG, name: "Chantier 1", ...SITE, radius: 20, managerId: "e-cdp", teamEmployeeIds: ["e-emp"] });
    await db.doc("sites/s2").set({ organizationId: ORG, name: "Chantier 2", lat: 36.8, lng: 3.1, radius: 20, managerId: "e-autre", teamEmployeeIds: [] });
    await db.doc("documents/contrat").set({ organizationId: ORG, name: "Contrat", category: "Contrat", addedByUid: "rh", linkedTo: "Général" });
    await db.doc("documents/plan").set({ organizationId: ORG, name: "Plan", category: "Plan", addedByUid: "rh", linkedTo: "Général" });
    await db.doc("tasks/t1").set({ organizationId: ORG, title: "T" });
    await db.doc("employees/e-emp").set({ organizationId: ORG, firstName: "A", lastName: "B" });
    await db.doc("leaveRequests/l-annule").set({ organizationId: ORG, userId: "emp", employeeId: "e-emp", startDate: "2026-12-01", endDate: "2026-12-02", status: "annulé", createdAt: "x", updatedAt: "x" });
    await db.doc("notifications/n-emp2").set({ organizationId: ORG, recipientUid: "emp2", createdByUid: "rh" });
  });
}

const punch = (over = {}) => {
  const date = over.date ?? today();
  const employeeId = over.employeeId ?? "e-emp";
  return {
    id: `${employeeId}_${date}`,
    data: {
      organizationId: ORG, employeeId, userId: "emp", createdByUid: "emp", date, checkIn: "08:00", checkOut: null,
      mode: "site", state: "present", siteId: "s1", siteName: "Chantier 1", latitude: SITE.lat, longitude: SITE.lng,
      accuracy: 5, distanceMeters: 1, geolocationUsed: true, authorization: "standard", refusalReason: null, comment: "",
      createdAt: "x", updatedAt: "x", updatedBy: "emp", ...over,
    },
  };
};

before(async () => {
  env = await initializeTestEnvironment({ projectId: "demo-archipoint", firestore: { rules: readFileSync("firestore.rules", "utf8") } });
});
after(async () => env.cleanup());
beforeEach(seed);

describe("AUTH-01 — vérification de l'adresse e-mail à l'acceptation", () => {
  async function seedInvitation() {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc("invitations/invite-auth-01").set({
        token: "invite-auth-01",
        email: "invitee@example.com",
        employeeId: "e-invitee",
        employeeName: "Invitee",
        role: "Employé",
        organizationId: ORG,
        invitedBy: "direction",
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        acceptedAt: null,
        acceptedUid: null,
        revokedAt: null,
      });
    });
  }

  it("refuse l'acceptation si l'e-mail du compte n'est pas vérifié", async () => {
    await seedInvitation();
    const db = env.authenticatedContext("invitee-unverified", {
      email: "invitee@example.com",
      email_verified: false,
    }).firestore();
    await assertFails(db.doc("invitations/invite-auth-01").update({
      acceptedAt: new Date(),
      acceptedUid: "invitee-unverified",
    }));
  });

  it("autorise l'acceptation si l'e-mail du compte est vérifié", async () => {
    await seedInvitation();
    const db = env.authenticatedContext("invitee-verified", {
      email: "invitee@example.com",
      email_verified: true,
    }).firestore();
    await assertSucceeds(db.doc("invitations/invite-auth-01").update({
      acceptedAt: new Date(),
      acceptedUid: "invitee-verified",
    }));
  });
});

describe("AUTH-02 — restrictions de modification des profils par la Direction", () => {
  it("refuse l'ajout d'un champ de privilège non autorisé", async () => {
    await assertFails(as("direction").doc("users/emp").update({ isSuperAdmin: true }));
  });

  it("autorise la modification du rôle dans la liste des rôles valides", async () => {
    await assertSucceeds(as("direction").doc("users/emp").update({ role: "RH" }));
  });

  it("interdit à la Direction de déplacer un profil vers une autre organisation", async () => {
    await assertFails(as("direction").doc("users/emp").update({ organizationId: "org2" }));
  });
});

describe("AUTH-03 — lecture des invitations", () => {
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc("invitations/invite-auth-03").set({
        token: "invite-auth-03",
        email: "invitee@example.com",
        employeeId: "e-invitee",
        employeeName: "Invitee",
        role: "Employé",
        organizationId: ORG,
        invitedBy: "direction",
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        acceptedAt: null,
        acceptedUid: null,
        revokedAt: null,
      });
    });
  });

  it("refuse la lecture anonyme d'une invitation", async () => {
    await assertFails(env.unauthenticatedContext().firestore().doc("invitations/invite-auth-03").get());
  });

  it("refuse la lecture au compte correspondant tant que son e-mail n'est pas vérifié", async () => {
    const db = env.authenticatedContext("invitee-unverified", {
      email: "invitee@example.com",
      email_verified: false,
    }).firestore();
    await assertFails(db.doc("invitations/invite-auth-03").get());
  });

  it("autorise la lecture au compte vérifié correspondant à l'e-mail invité", async () => {
    const db = env.authenticatedContext("invitee-verified", {
      email: "invitee@example.com",
      email_verified: true,
    }).firestore();
    await assertSucceeds(db.doc("invitations/invite-auth-03").get());
  });

  it("refuse la lecture à un compte authentifié avec une autre adresse", async () => {
    const db = env.authenticatedContext("other", { email: "other@example.com" }).firestore();
    await assertFails(db.doc("invitations/invite-auth-03").get());
  });
});

describe("AUTH-04 — prévention de l'escalade de privilèges", () => {
  const invitation = (role) => ({
    token: "invite-role-test",
    email: "new-user@example.com",
    employeeId: "e-new",
    employeeName: "New User",
    role,
    organizationId: ORG,
    invitedBy: "rh",
    createdAt: new Date(),
    expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    acceptedAt: null,
    acceptedUid: null,
    revokedAt: null,
  });

  it("refuse à RH de créer une invitation Direction", async () => {
    await assertFails(as("rh").doc("invitations/invite-rh-direction").set(invitation("Direction")));
  });

  it("autorise la Direction à inviter un autre compte Direction", async () => {
    await assertSucceeds(as("direction").doc("invitations/invite-direction-direction").set({
      ...invitation("Direction"),
      invitedBy: "direction",
    }));
  });

  it("refuse à RH de promouvoir directement un membre", async () => {
    await assertFails(as("rh").doc("users/emp").update({ role: "Direction" }));
  });
});

describe("AUTH-05 — attribution des rôles", () => {
  it("autorise la Direction à attribuer un rôle valide à un membre de son organisation", async () => {
    await assertSucceeds(as("direction").doc("users/emp").update({ role: "RH" }));
  });

  it("refuse à RH de modifier le rôle d'un membre", async () => {
    await assertFails(as("rh").doc("users/emp").update({ role: "Chef de projet" }));
  });

  it("refuse un rôle qui ne figure pas dans la liste autorisée", async () => {
    await assertFails(as("direction").doc("users/emp").update({ role: "Super Admin" }));
  });
});

describe("AUTH-06 — prévention de l'auto-élévation", () => {
  it("un employé ne peut pas modifier son propre rôle", async () => {
    await assertFails(as("emp").doc("users/emp").update({ role: "Direction" }));
  });

  it("RH ne peut pas s'attribuer le rôle Direction", async () => {
    await assertFails(as("rh").doc("users/rh").update({ role: "Direction" }));
  });

  it("un utilisateur ne peut pas modifier son propre organizationId", async () => {
    await assertFails(as("emp").doc("users/emp").update({ organizationId: "org2" }));
  });
});

describe("AUTH-07 — protection des attributs sensibles du profil", () => {
  it("la Direction ne peut pas ajouter isSuperAdmin", async () => {
    await assertFails(as("direction").doc("users/emp").update({ isSuperAdmin: true }));
  });

  it("la Direction ne peut pas injecter une liste permissions", async () => {
    await assertFails(as("direction").doc("users/emp").update({ permissions: ["admin", "payroll"] }));
  });

  it("la Direction ne peut pas modifier l'adresse e-mail du profil", async () => {
    await assertFails(as("direction").doc("users/emp").update({ email: "attacker@example.com" }));
  });

  it("la Direction ne peut pas modifier l'identifiant de l'organisation", async () => {
    await assertFails(as("direction").doc("users/emp").update({ organizationId: "org2" }));
  });

  it("un utilisateur ne peut pas modifier son employeeId", async () => {
    await assertFails(as("emp").doc("users/emp").update({ employeeId: "e-dir" }));
  });
});

describe("AUTH-08 — cohérence des permissions côté serveur", () => {
  it("un champ permissions ajouté au profil ne donne pas de droits supplémentaires", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc("users/emp").update({ permissions: ["admin", "payroll", "write"] });
    });
    await assertFails(as("emp").doc("documents/contrat").get());
  });

  it("un rôle Consultation ne peut pas créer une tâche même avec des permissions déclarées", async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc("users/lecteur").update({ permissions: ["admin", "write"] });
    });
    await assertFails(as("lecteur").doc("tasks/auth-08").set({
      organizationId: ORG,
      title: "Tentative",
      column: "todo",
      priority: "normale",
      assigneeId: null,
      dueAt: "2026-12-17",
      tags: [],
      projectId: null,
      createdByUid: "lecteur",
      updatedBy: "lecteur",
    }));
  });
});

describe("AUTH-09 — expiration des invitations", () => {
  const makeInvitation = (expiresAt) => ({
    token: "invite-auth-09",
    email: "invitee@example.com",
    employeeId: "e-invitee",
    employeeName: "Invitee",
    role: "Employé",
    organizationId: ORG,
    invitedBy: "rh",
    createdAt: new Date(),
    expiresAt,
    acceptedAt: null,
    acceptedUid: null,
    revokedAt: null,
  });

  async function seedInvitation(expiresAt) {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc("invitations/invite-auth-09").set(makeInvitation(expiresAt));
    });
  }

  it("refuse la création d'une invitation déjà expirée", async () => {
    await assertFails(as("rh").doc("invitations/auth-09-expired-create").set({
      ...makeInvitation(new Date(Date.now() - 60_000)),
      token: "auth-09-expired-create",
    }));
  });

  it("refuse une invitation dont la validité dépasse sept jours", async () => {
    await assertFails(as("rh").doc("invitations/auth-09-too-long").set({
      ...makeInvitation(new Date(Date.now() + 8 * 24 * 60 * 60 * 1000)),
      token: "auth-09-too-long",
    }));
  });

  it("autorise la création d'une invitation valide dans la limite de sept jours", async () => {
    await assertSucceeds(as("rh").doc("invitations/auth-09-valid-create").set({
      ...makeInvitation(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)),
      token: "auth-09-valid-create",
    }));
  });

  it("refuse l'acceptation d'une invitation expirée, même avec un e-mail vérifié", async () => {
    await seedInvitation(new Date(Date.now() - 60_000));
    const db = env.authenticatedContext("invitee-expired", {
      email: "invitee@example.com",
      email_verified: true,
    }).firestore();
    await assertFails(db.doc("invitations/invite-auth-09").update({
      acceptedAt: new Date(),
      acceptedUid: "invitee-expired",
    }));
  });

  it("autorise l'acceptation d'une invitation encore valide", async () => {
    await seedInvitation(new Date(Date.now() + 60 * 60 * 1000));
    const db = env.authenticatedContext("invitee-valid", {
      email: "invitee@example.com",
      email_verified: true,
    }).firestore();
    await assertSucceeds(db.doc("invitations/invite-auth-09").update({
      acceptedAt: new Date(),
      acceptedUid: "invitee-valid",
    }));
  });
});

describe("AUTH-10 — intégrité du profil lors de sa création", () => {
  const profile = (uid, over = {}) => ({
    uid,
    email: "invitee-auth-10@example.com",
    displayName: "Nouvel utilisateur",
    photoURL: null,
    organizationId: ORG,
    employeeId: "e-auth-10",
    role: "Employé",
    invitationId: "invite-auth-10",
    phone: "",
    createdAt: new Date(),
    updatedAt: new Date(),
    ...over,
  });

  async function seedAcceptedInvitation() {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc("invitations/invite-auth-10").set({
        token: "invite-auth-10",
        email: "invitee-auth-10@example.com",
        employeeId: "e-auth-10",
        employeeName: "Nouvel utilisateur",
        role: "Employé",
        organizationId: ORG,
        invitedBy: "direction",
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        acceptedAt: new Date(),
        acceptedUid: "new-user-auth-10",
        revokedAt: null,
      });
    });
  }

  it("refuse l'injection de isSuperAdmin lors de la création", async () => {
    await seedAcceptedInvitation();
    const db = env.authenticatedContext("new-user-auth-10", {
      email: "invitee-auth-10@example.com",
      email_verified: true,
    }).firestore();
    await assertFails(db.doc("users/new-user-auth-10").set(profile("new-user-auth-10", { isSuperAdmin: true })));
  });

  it("refuse l'injection d'une liste permissions lors de la création", async () => {
    await seedAcceptedInvitation();
    const db = env.authenticatedContext("new-user-auth-10", {
      email: "invitee-auth-10@example.com",
      email_verified: true,
    }).firestore();
    await assertFails(db.doc("users/new-user-auth-10").set(profile("new-user-auth-10", { permissions: ["admin", "payroll"] })));
  });

  it("refuse un uid de profil différent de l'utilisateur authentifié", async () => {
    await seedAcceptedInvitation();
    const db = env.authenticatedContext("new-user-auth-10", {
      email: "invitee-auth-10@example.com",
      email_verified: true,
    }).firestore();
    await assertFails(db.doc("users/new-user-auth-10").set(profile("another-uid")));
  });

  it("refuse une adresse e-mail de profil différente du jeton Auth", async () => {
    await seedAcceptedInvitation();
    const db = env.authenticatedContext("new-user-auth-10", {
      email: "invitee-auth-10@example.com",
      email_verified: true,
    }).firestore();
    await assertFails(db.doc("users/new-user-auth-10").set(profile("new-user-auth-10", { email: "attacker@example.com" })));
  });

  it("autorise la création d'un profil conforme à l'invitation", async () => {
    await seedAcceptedInvitation();
    const db = env.authenticatedContext("new-user-auth-10", {
      email: "invitee-auth-10@example.com",
      email_verified: true,
    }).firestore();
    await assertSucceeds(db.doc("users/new-user-auth-10").set(profile("new-user-auth-10")));
  });
});

describe("Documents confidentiels", () => {
  it("un employé ne lit pas un contrat", async () => { await assertFails(as("emp").doc("documents/contrat").get()); });
  it("les RH lisent un contrat", async () => { await assertSucceeds(as("rh").doc("documents/contrat").get()); });
  it("un chef de projet ne lit pas un contrat", async () => { await assertFails(as("cdp").doc("documents/contrat").get()); });
  it("un employé lit un plan", async () => { await assertSucceeds(as("emp").doc("documents/plan").get()); });
  it("requête par catégorie ouverte : autorisée", async () => {
    await assertSucceeds(as("emp").collection("documents").where("organizationId", "==", ORG).where("category", "==", "Plan").get());
  });
  it("requête sur toute l'organisation : refusée pour un employé", async () => {
    await assertFails(as("emp").collection("documents").where("organizationId", "==", ORG).get());
  });
});

describe("Pointage", () => {
  it("pointer aujourd'hui près du chantier (équipe) : autorisé", async () => {
    const p = punch(); await assertSucceeds(as("emp").doc(`attendances/${p.id}`).set(p.data));
  });
  it("un employé peut pointer pour remplacer une absence historique du jour", async () => {
    const p = punch({ createdByUid: "rh", createdAt: "created-before" });
    await env.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc("attendances/" + p.id).set({ ...p.data, state: "absent", checkIn: null, createdByUid: "rh", createdAt: "created-before" });
    });
    await assertSucceeds(as("emp").doc("attendances/" + p.id).set({ ...p.data, createdByUid: "rh", createdAt: "created-before" }));
  });
  it("pointer pour une date passée : refusé", async () => {
    const p = punch({ date: daysAgo(5) }); await assertFails(as("emp").doc(`attendances/${p.id}`).set(p.data));
  });
  it("pointer loin du chantier : refusé", async () => {
    const p = punch({ latitude: SITE.lat + 0.01 }); await assertFails(as("emp").doc(`attendances/${p.id}`).set(p.data));
  });
  it("pointer sans coordonnées avec geolocationUsed : refusé", async () => {
    const p = punch({ latitude: null, longitude: null }); await assertFails(as("emp").doc(`attendances/${p.id}`).set(p.data));
  });
  it("pointer sur un chantier dont on n'est pas de l'équipe : refusé", async () => {
    const p = punch({ siteId: "s2", latitude: 36.8, longitude: 3.1 }); await assertFails(as("emp").doc(`attendances/${p.id}`).set(p.data));
  });
  it("Bureau Archimed : autorisé au bureau, refusé ailleurs", async () => {
    const ok = punch({ siteId: "archimed-office", latitude: OFFICE.lat, longitude: OFFICE.lng });
    await assertSucceeds(as("emp").doc(`attendances/${ok.id}`).set(ok.data));
    const ko = punch({ employeeId: "e-emp2", userId: "emp2", createdByUid: "emp2", updatedBy: "emp2", siteId: "archimed-office", latitude: SITE.lat + 0.01, longitude: SITE.lng });
    await assertFails(as("emp2").doc(`attendances/${ko.id}`).set(ko.data));
  });
  it("télétravail sans autorisation individuelle : refusé", async () => {
    const p = punch({ mode: "telework", siteId: null, siteName: "Télétravail", latitude: null, longitude: null, geolocationUsed: false });
    await assertFails(as("emp").doc(`attendances/${p.id}`).set(p.data));
  });
});

describe("Politiques de présence", () => {
  const policy = (employeeId) => ({ organizationId: ORG, employeeId, workMode: "fixed_site", allowNoGeolocation: false, allowTelework: true, allowMobileSiteSelection: false });
  it("un chef de projet ne peut pas s'accorder le télétravail", async () => {
    await assertFails(as("cdp").doc("presencePolicies/e-cdp").set(policy("e-cdp")));
  });
  it("un chef de projet configure un collaborateur", async () => {
    await assertSucceeds(as("cdp").doc("presencePolicies/e-emp").set(policy("e-emp")));
  });
  it("l'identifiant du document doit être celui de l'employé", async () => {
    await assertFails(as("cdp").doc("presencePolicies/autre").set(policy("e-emp")));
  });
  it("un employé ne configure rien", async () => {
    await assertFails(as("emp").doc("presencePolicies/e-emp").set(policy("e-emp")));
  });
});

describe("Chantiers", () => {
  const site = (over) => ({ organizationId: ORG, name: "Chantier 2", lat: 36.8, lng: 3.1, radius: 20, managerId: "e-autre", teamEmployeeIds: [], ...over });
  it("un chef de projet ne déplace pas le chantier d'un autre", async () => {
    await assertFails(as("cdp").doc("sites/s2").set(site({ lat: 36.9 })));
  });
  it("un chef de projet modifie le reste de la fiche", async () => {
    await assertSucceeds(as("cdp").doc("sites/s2").set(site({ name: "Renommé" })));
  });
  it("les RH déplacent un chantier ; latitude invalide refusée", async () => {
    await assertSucceeds(as("rh").doc("sites/s2").set(site({ lat: 36.9 })));
    await assertFails(as("rh").doc("sites/s2").set(site({ lat: 120 })));
  });
});

describe("Congés, paramètres, rôles, isolation", () => {
  it("dates incohérentes : refusé", async () => {
    await assertFails(as("emp").doc("leaveRequests/l1").set({ organizationId: ORG, userId: "emp", employeeId: "e-emp", startDate: "2026-12-10", endDate: "2026-12-01", status: "en attente", createdAt: "x", updatedAt: "x" }));
  });
  it("un employé ne crée pas une demande déjà approuvée", async () => {
    await assertFails(as("emp").doc("leaveRequests/l2").set({ organizationId: ORG, userId: "emp", employeeId: "e-emp", startDate: "2026-12-01", endDate: "2026-12-02", status: "approuvé", createdAt: "x", updatedAt: "x" }));
  });
  it("une demande annulée ne peut pas être ré-approuvée", async () => {
    await assertFails(as("rh").doc("leaveRequests/l-annule").set({ organizationId: ORG, userId: "emp", employeeId: "e-emp", startDate: "2026-12-01", endDate: "2026-12-02", status: "approuvé", createdAt: "x", updatedAt: "y" }));
  });
  it("taux horaire négatif refusé ; employé ne modifie pas les paramètres", async () => {
    await assertFails(as("rh").doc(`settings/${ORG}`).set({ organizationId: ORG, hourlyRate: -1 }));
    await assertSucceeds(as("rh").doc(`settings/${ORG}`).set({ organizationId: ORG, hourlyRate: 950 }));
    await assertFails(as("emp").doc(`settings/${ORG}`).set({ organizationId: ORG, hourlyRate: 950 }));
  });
  it("un employé ne change pas son rôle", async () => {
    await assertFails(as("emp").doc("users/emp").update({ role: "Direction" }));
  });
  it("un autre organisation ne lit rien", async () => {
    await assertFails(as("etranger").doc("tasks/t1").get());
    await assertFails(as("etranger").doc("employees/e-emp").get());
  });
  it("Consultation ne crée aucune tâche", async () => {
    await assertFails(as("lecteur").doc("tasks/t9").set({ organizationId: ORG, title: "x", column: "todo", priority: "normale", assigneeId: null, dueAt: "2026-12-01", tags: [], projectId: null, createdByUid: "lecteur", updatedBy: "lecteur" }));
  });
  it("un employé ne lit pas la notification d'un autre", async () => {
    await assertFails(as("emp").doc("notifications/n-emp2").get());
  });
});
