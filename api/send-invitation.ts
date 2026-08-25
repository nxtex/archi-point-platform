import type { VercelRequest, VercelResponse } from "@vercel/node";

function escapeHtml(value: string): string {
  return value.replace(/[&<>'\"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '\"': "&quot;" }[character] ?? character));
}

export default async function handler(request: VercelRequest, response: VercelResponse) {
  if (request.method !== "POST") {
    return response.status(405).json({ error: "Method not allowed" });
  }

  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.INVITATION_FROM_EMAIL;
  if (!apiKey || !from) {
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

  const resendResponse = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject: "Votre invitation ArchiPoint",
      html: `<div style="font-family:Arial,sans-serif;line-height:1.6;max-width:640px;margin:auto"><h2>Bienvenue sur ArchiPoint</h2><p>Bonjour ${safeName},</p><p>${safeInviter} vous invite à rejoindre ArchiPoint avec le rôle <strong>${safeRole}</strong>.</p><p>Cliquez sur le bouton ci-dessous pour créer votre compte et définir votre mot de passe :</p><p><a href="${safeUrl}" style="display:inline-block;padding:12px 18px;border-radius:8px;background:#111;color:#fff;text-decoration:none">Créer mon compte</a></p><p>Ce lien est valable 7 jours.</p><p>Si vous n'attendiez pas cette invitation, vous pouvez ignorer ce message.</p></div>`,
    }),
  });

  if (!resendResponse.ok) {
    const errorText = await resendResponse.text();
    console.error("[Invitation email] Resend error", errorText);
    return response.status(502).json({ error: "Unable to send invitation email." });
  }

  return response.status(200).json({ ok: true });
}
