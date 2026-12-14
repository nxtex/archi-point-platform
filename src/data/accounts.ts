import type { Role } from "@/lib/auth";

import { newId } from "./store";

/**
 * Comptes utilisateurs et invitations (couche locale de démonstration).
 * Un collaborateur créé reçoit un lien d'invitation : il définit lui-même
 * son mot de passe, sa photo et ses informations personnelles.
 */
const ACCOUNTS_KEY = "archipoint.accounts.v1";
const INVITES_KEY = "archipoint.invitations.v1";

export interface Account {
  id: string;
  email: string;
  secret: string;
  role: Role;
  employeeId: string | null;
  name: string;
  photo: string;
  phone: string;
  createdAt: string;
}

export interface Invitation {
  token: string;
  employeeId: string;
  employeeName: string;
  email: string;
  role: Role;
  createdAt: string;
  expiresAt: string;
  acceptedAt: string | null;
  invitedBy: string;
}

function read<T>(key: string): T[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T[]) : [];
  } catch {
    return [];
  }
}

function write<T>(key: string, list: T[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(list));
  } catch {
    /* stockage indisponible */
  }
}

/** Empreinte non réversible « suffisante pour une démo front-only ». */
export function hashSecret(password: string): string {
  let h = 5381;
  for (let i = 0; i < password.length; i += 1) h = (h * 33) ^ password.charCodeAt(i);
  return `h${(h >>> 0).toString(36)}${password.length.toString(36)}`;
}

export function listAccounts(): Account[] {
  return read<Account>(ACCOUNTS_KEY);
}

export function findAccount(email: string): Account | null {
  const key = email.trim().toLowerCase();
  return listAccounts().find((a) => a.email.toLowerCase() === key) ?? null;
}

export function saveAccount(account: Account) {
  const list = listAccounts();
  const index = list.findIndex((a) => a.id === account.id);
  if (index >= 0) list[index] = account;
  else list.push(account);
  write(ACCOUNTS_KEY, list);
}

export function listInvitations(): Invitation[] {
  return read<Invitation>(INVITES_KEY).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function findInvitation(token: string): Invitation | null {
  return listInvitations().find((i) => i.token === token) ?? null;
}

export function saveInvitation(invitation: Invitation) {
  const list = read<Invitation>(INVITES_KEY);
  const index = list.findIndex((i) => i.token === invitation.token);
  if (index >= 0) list[index] = invitation;
  else list.push(invitation);
  write(INVITES_KEY, list);
}

export function revokeInvitation(token: string) {
  write(
    INVITES_KEY,
    read<Invitation>(INVITES_KEY).filter((i) => i.token !== token),
  );
}

export interface NewInvitation {
  employeeId: string;
  employeeName: string;
  email: string;
  role: Role;
  invitedBy: string;
}

/** Crée une invitation valable 7 jours et retourne le lien d'inscription. */
export function createInvitation(input: NewInvitation): Invitation {
  const now = new Date();
  const invitation: Invitation = {
    token: newId("inv").replace("inv-", ""),
    employeeId: input.employeeId,
    employeeName: input.employeeName,
    email: input.email,
    role: input.role,
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + 7 * 24 * 3600 * 1000).toISOString(),
    acceptedAt: null,
    invitedBy: input.invitedBy,
  };
  saveInvitation(invitation);
  return invitation;
}

function publicAppOrigin(): string {
  const configuredOrigin = import.meta.env["VITE_PUBLIC_APP_URL"]?.trim().replace(/\/$/, "");
  if (configuredOrigin) return configuredOrigin;
  if (typeof window === "undefined") return "";
  const browserOrigin = window.location.origin;
  if (/^https:\/\/archipoint-platform-(?!nxtexs-projects\.vercel\.app$).+\.vercel\.app$/i.test(browserOrigin)) {
    return "https://archipoint-platform.vercel.app";
  }
  return browserOrigin;
}

export function invitationLink(token: string): string {
  return `${publicAppOrigin()}/invitation?token=${encodeURIComponent(token)}`;
}

export function invitationStatus(invitation: Invitation): "acceptée" | "expirée" | "en attente" {
  if (invitation.acceptedAt) return "acceptée";
  if (new Date(invitation.expiresAt).getTime() < Date.now()) return "expirée";
  return "en attente";
}
