const nodemailer = require("nodemailer");

function escapeHtml(value) {
  return value.replace(/[&<>\"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[character]));
}

function buildInvitationHtml({ employeeName, inviterName, role, invitationUrl }) {
  const safeName = escapeHtml(employeeName);
  const safeInviter = escapeHtml(inviterName);
  const safeRole = escapeHtml(role);
  const safeUrl = escapeHtml(invitationUrl);
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>Invitation ArchiPoint.</title></head><body style="margin:0;padding:0;background:#f7f3ef;font-family:Arial,Helvetica,sans-serif;color:#231f20"><div style="display:none;max-height:0;overflow:hidden;opacity:0">Vous êtes invité à rejoindre ArchiPoint.</div><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f7f3ef;padding:32px 16px"><tr><td align="center"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:640px;background:#fff;border:1px solid #eadfd8;border-radius:22px;overflow:hidden"><tr><td style="background:#5f1f2c;padding:30px 40px"><div style="font-size:20px;font-weight:700;color:#fff;margin-bottom:22px">ArchiPoint.</div><div style="font-size:13px;letter-spacing:2px;text-transform:uppercase;color:#f1dfe3;font-weight:700;margin-bottom:12px">ARCHIPOINT.</div><div style="font-size:32px;line-height:1.15;font-weight:700;color:#fff">Vous êtes invité.</div></td></tr><tr><td style="padding:40px"><div style="display:inline-block;padding:7px 12px;border-radius:999px;background:#f8edf0;color:#6b2231;font-size:12px;font-weight:700;letter-spacing:.7px;text-transform:uppercase">Invitation d'équipe</div><h1 style="margin:20px 0 12px;font-size:28px;line-height:1.2;color:#231f20">Bienvenue sur ArchiPoint., ${safeName}</h1><p style="margin:0 0 18px;font-size:16px;line-height:1.7;color:#5a5250">${safeInviter} vous invite à rejoindre l’espace ArchiPoint. de votre organisation.</p><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:28px 0;background:#faf7f4;border:1px solid #eee3dc;border-radius:16px"><tr><td style="padding:18px 20px"><div style="font-size:12px;color:#8b817d;text-transform:uppercase;letter-spacing:.8px;margin-bottom:6px">Votre rôle</div><div style="font-size:20px;font-weight:700;color:#5f1f2c">${safeRole}</div></td></tr></table><p style="margin:0 0 24px;font-size:15px;line-height:1.7;color:#5a5250">Créez votre compte en quelques secondes et définissez votre mot de passe pour accéder à votre espace.</p><table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 26px"><tr><td align="center" style="border-radius:12px;background:#5f1f2c"><a href="${safeUrl}" style="display:inline-block;padding:15px 24px;border-radius:12px;background:#5f1f2c;color:#fff;text-decoration:none;font-size:15px;font-weight:700">Créer mon compte &nbsp;→</a></td></tr></table><div style="padding:16px 18px;border-left:4px solid #7a2638;background:#faf7f4;border-radius:10px;color:#655c58;font-size:13px;line-height:1.6"><strong style="color:#3f3734">À noter :</strong> ce lien d’invitation est valable 7 jours et ne doit pas être partagé.</div><p style="margin:28px 0 0;font-size:13px;line-height:1.6;color:#8b817d">Si vous n’attendiez pas cette invitation, ignorez simplement cet e-mail.</p></td></tr><tr><td style="padding:22px 40px;background:#fbf8f5;border-top:1px solid #eee3dc;text-align:center"><div style="font-size:12px;color:#8b817d;line-height:1.6">ArchiPoint. · Gestion d’équipe, projets et collaborateurs</div></td></tr></table><div style="max-width:640px;padding:18px 10px 0;text-align:center;color:#a19690;font-size:11px">Cet e-mail a été envoyé automatiquement depuis ArchiPoint.</div></td></tr></table></body></html>`;
}

const MANAGER_ROLES = ["Direction", "RH"];

function firebaseConfig() {
  return {
    apiKey: process.env.FIREBASE_API_KEY || process.env.VITE_FIREBASE_API_KEY,
    projectId: process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID,
  };
}

function bearerToken(request) {
  const header = request.headers?.authorization || request.headers?.Authorization || "";
  const match = /^Bearer\s+(.+)$/i.exec(header);
  return match ? match[1] : "";
}

/** Valide le jeton Firebase de l'appelant (API REST publique, sans clé de service) et renvoie son uid. */
async function verifyIdToken(idToken, apiKey) {
  const response = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken }),
  });
  if (!response.ok) return null;
  const data = await response.json().catch(() => null);
  const user = data?.users?.[0];
  return user?.localId ? { uid: user.localId } : null;
}

/** Lit un document Firestore avec le jeton de l'appelant : les règles de sécurité s'appliquent. */
async function readDocument(path, idToken, projectId) {
  const response = await fetch(`https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/${path}`, {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (!response.ok) return null;
  const data = await response.json().catch(() => null);
  return data?.fields ?? null;
}

const text = (field) => (field && typeof field.stringValue === "string" ? field.stringValue : "");

function allowedOrigins(request) {
  const configured = (process.env.INVITATION_ALLOWED_ORIGINS || process.env.VITE_PUBLIC_APP_URL || "")
    .split(",").map((value) => value.trim().replace(/\/$/, "")).filter(Boolean);
  const host = request.headers?.["x-forwarded-host"] || request.headers?.host;
  if (host) configured.push(`https://${host}`);
  return configured;
}

module.exports = async function handler(request, response) {
  if (request.method !== "POST") return response.status(405).json({ error: "Method not allowed" });
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const from = process.env.INVITATION_FROM_EMAIL || user;
  if (!user || !pass || !from) return response.status(503).json({ error: "Email service is not configured." });
  const { apiKey, projectId } = firebaseConfig();
  if (!apiKey || !projectId) return response.status(503).json({ error: "Firebase is not configured on the server." });

  const body = request.body || {};
  const to = typeof body.to === "string" ? body.to.trim().toLowerCase() : "";
  const employeeName = typeof body.employeeName === "string" ? body.employeeName.trim() : "";
  const inviterName = typeof body.inviterName === "string" && body.inviterName.trim() ? body.inviterName.trim() : "L'équipe ArchiPoint";
  const role = typeof body.role === "string" && body.role.trim() ? body.role.trim() : "Employé";
  const invitationUrl = typeof body.invitationUrl === "string" ? body.invitationUrl.trim() : "";
  if (!to || !employeeName || !invitationUrl) return response.status(400).json({ error: "Missing invitation email fields." });

  // 1. L'appelant doit être connecté.
  const idToken = bearerToken(request);
  if (!idToken) return response.status(401).json({ error: "Authentication required." });
  const caller = await verifyIdToken(idToken, apiKey);
  if (!caller) return response.status(401).json({ error: "Invalid session." });

  // 2. Il doit être Direction ou RH.
  const profile = await readDocument(`users/${encodeURIComponent(caller.uid)}`, idToken, projectId);
  if (!profile || !MANAGER_ROLES.includes(text(profile.role))) return response.status(403).json({ error: "Not allowed to send invitations." });

  // 3. Le lien doit pointer vers l'application et désigner une invitation réelle de son organisation,
  //    destinée à cette adresse : le service ne peut pas servir à envoyer un message arbitraire.
  let url;
  try { url = new URL(invitationUrl); } catch { return response.status(400).json({ error: "Invalid invitation URL." }); }
  if (url.pathname !== "/invitation" || !allowedOrigins(request).includes(url.origin)) return response.status(400).json({ error: "Invalid invitation URL." });
  const token = url.searchParams.get("token") || "";
  if (!token) return response.status(400).json({ error: "Invalid invitation URL." });
  const invitation = await readDocument(`invitations/${encodeURIComponent(token)}`, idToken, projectId);
  if (!invitation || text(invitation.email) !== to || text(invitation.organizationId) !== text(profile.organizationId) || text(invitation.invitedBy) !== caller.uid) {
    return response.status(403).json({ error: "Invitation does not match." });
  }
  if (invitation.acceptedAt?.timestampValue || invitation.revokedAt?.timestampValue) return response.status(409).json({ error: "Invitation is no longer usable." });

  const transporter = nodemailer.createTransport({ host: process.env.SMTP_HOST || "smtp.gmail.com", port: Number(process.env.SMTP_PORT || "465"), secure: String(process.env.SMTP_SECURE ?? "true") !== "false", auth: { user, pass } });
  try {
    await transporter.sendMail({ from, to, subject: "Vous êtes invité à rejoindre ArchiPoint.", text: `Bienvenue sur ArchiPoint.\n\nBonjour ${employeeName},\n\n${inviterName} vous invite à rejoindre ArchiPoint. avec le rôle ${role}.\n\nCréez votre compte ici : ${invitationUrl}\n\nCe lien est valable 7 jours.`, html: buildInvitationHtml({ employeeName, inviterName, role, invitationUrl }) });
  } catch (error) { console.error("[Invitation email] SMTP error", error instanceof Error ? error.message : error); return response.status(502).json({ error: "Unable to send invitation email." }); }
  return response.status(200).json({ ok: true });
};
