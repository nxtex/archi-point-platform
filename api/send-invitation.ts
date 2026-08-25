import type { VercelRequest, VercelResponse } from "@vercel/node";
import nodemailer from "nodemailer";

function escapeHtml(value: string): string {
  return value.replace(/[&<>'\"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '\"': "&quot;" }[character] ?? character));
}

export default async function handler(request: VercelRequest, response: VercelResponse) {
  if (request.method !== "POST") {
    return response.status(405).json({ error: "Method not allowed" });
  }

  const host = process.env.SMTP_HOST || "smtp.gmail.com";
  const port = Number(process.env.SMTP_PORT || "465");
  const secure = String(process.env.SMTP_SECURE ?? "true") !== "false";
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const from = process.env.INVITATION_FROM_EMAIL || user;

  if (!user || !pass || !from) {
    return response.status(503).json({ error: "Email service is not configured." });
  }

  const body = request.body as { to?: string; employeeName?: string; inviterName?: string; role?: string; invitationUrl?: string };
  const to = body?.to?.trim().toLowerCase();
  const employeeName = body?.employeeName?.trim();
  const inviterName = body?.inviterName?.trim() || "L'équipe ArchiPoint";
  const role = body?.role?.trim() || "Employé";
  const invitationUrl = body?.invitationUrl?.trim();

  if (!to || !employeeName || !invitationUrl) {
    return response.status(400).json({ error: "Missing invitation email fields." });
  }

  const safeName = escapeHtml(employeeName);
  const safeInviter = escapeHtml(inviterName);
  const safeRole = escapeHtml(role);
  const safeUrl = escapeHtml(invitationUrl);

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: { user, pass },
  });

  try {
    await transporter.sendMail({
      from,
      to,
      subject: "Votre invitation ArchiPoint",
      html: `<div style="font-family:Arial,sans-serif;line-height:1.6;max-width:640px;margin:auto"><h2>Bienvenue sur ArchiPoint</h2><p>Bonjour ${safeName},</p><p>${safeInviter} vous invite à rejoindre ArchiPoint avec le rôle <strong>${safeRole}</strong>.</p><p>Cliquez sur le bouton ci-dessous pour créer votre compte et définir votre mot de passe :</p><p><a href="${safeUrl}" style="display:inline-block;padding:12px 18px;border-radius:8px;background:#111;color:#fff;text-decoration:none">Créer mon compte</a></p><p>Ce lien est valable 7 jours.</p><p>Si vous n'attendiez pas cette invitation, vous pouvez ignorer ce message.</p></div>`,
      text: `Bienvenue sur ArchiPoint\n\nBonjour ${employeeName},\n\n${inviterName} vous invite à rejoindre ArchiPoint avec le rôle ${role}.\n\nCréez votre compte ici : ${invitationUrl}\n\nCe lien est valable 7 jours.`,
    });
  } catch (error) {
    console.error("[Invitation email] SMTP error", error instanceof Error ? error.message : error);
    return response.status(502).json({ error: "Unable to send invitation email." });
  }

  return response.status(200).json({ ok: true });
}
