import type {
  Alert,
  AttendanceRecord,
  AttendanceStatus,
  AuditEntry,
  CalendarEvent,
  Department,
  Employee,
  MonthlySheet,
  MonthlySheetRow,
  Project,
  PunchEntry,
  Site,
  Task,
} from "./types";

/** PRNG déterministe : aucune dépendance à Math.random (compat SSR/edge). */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const PHOTOS = [
  "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=200&q=80",
  "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=200&q=80",
  "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&q=80",
  "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80",
  "https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=200&q=80",
  "https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=200&q=80",
  "https://images.unsplash.com/photo-1531123897727-8f129e1688ce?auto=format&fit=crop&w=200&q=80",
  "https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=200&q=80",
  "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=200&q=80",
  "https://images.unsplash.com/photo-1508214751196-bcfd4ca60f91?auto=format&fit=crop&w=200&q=80",
  "https://images.unsplash.com/photo-1521119989659-a83eee488004?auto=format&fit=crop&w=200&q=80",
  "https://images.unsplash.com/photo-1552058544-f2b08422138a?auto=format&fit=crop&w=200&q=80",
];

export const ARCHI_IMAGES = {
  hero: "https://images.unsplash.com/photo-1487958449943-2429e8be8625?auto=format&fit=crop&w=1600&q=80",
  plans: "https://images.unsplash.com/photo-1503387762-592deb58ef4e?auto=format&fit=crop&w=1200&q=80",
  studio: "https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1200&q=80",
  meeting: "https://images.unsplash.com/photo-1517245386807-bb43389c1d7b?auto=format&fit=crop&w=1200&q=80",
  model: "https://images.unsplash.com/photo-1503174971373-b1f69850bded?auto=format&fit=crop&w=1200&q=80",
  urban: "https://images.unsplash.com/photo-1449824913935-59a10b8d2000?auto=format&fit=crop&w=1200&q=80",
  interior: "https://images.unsplash.com/photo-1493809842364-78817add7ffb?auto=format&fit=crop&w=1200&q=80",
  siteWork: "https://images.unsplash.com/photo-1541888946425-d81bb19240f5?auto=format&fit=crop&w=1200&q=80",
  facade: "https://images.unsplash.com/photo-1470723710355-95304d8aece4?auto=format&fit=crop&w=1200&q=80",
  tower: "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1200&q=80",
  drawing: "https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1200&q=80",
  museum: "https://images.unsplash.com/photo-1518005020951-eccb494ad742?auto=format&fit=crop&w=1200&q=80",
};

/** Matricule, prénom, nom, fonction, département — repris de l'export de pointage Archimed. */
const PEOPLE: Array<[string, string, string, string, Department]> = [
  ["02", "Yacine", "Dellas Mohamed", "Chef de projet restauration", "Technique"],
  ["03", "Ibtihal", "Bensmaili", "Architecte chef de projet", "Technique"],
  ["04", "Nadia", "Rekai", "Responsable administration & RH", "Administration"],
  ["05", "Manel", "Karbouche", "Architecte de projet", "Technique"],
  ["06", "Yanis", "Si Bachir", "Ingénieur structure", "Technique"],
  ["07", "Amina", "Zidani", "Architecte du patrimoine", "Technique"],
  ["08", "Bouchra", "Adel", "Dessinatrice projeteuse", "Technique"],
  ["09", "Anis", "Boulardjam", "Conducteur de travaux", "Chantier"],
  ["10", "Hadjer", "Haouati", "Architecte HMONP", "Technique"],
  ["11", "Lydia", "Az", "Modeleuse BIM", "BIM"],
  ["14", "Abdelmoumen", "Benamghar", "Économiste de la construction", "Administration"],
  ["15", "Madjid", "Barkani", "Coordinateur chantier", "Chantier"],
  ["16", "Amine", "Djebaria", "Ingénieur VRD", "Technique"],
  ["17", "Djehane Ghezala", "Ouddane", "Architecte urbaniste", "Urbanisme"],
  ["18", "Tiziri", "Kaci", "Architecte de projet", "Technique"],
  ["19", "Fouzi", "Benhamou", "Métreur vérificateur", "Administration"],
  ["20", "Meriem", "Iraten", "Architecte du patrimoine", "Technique"],
  ["22", "Sonia", "Mellouk", "Coordinatrice BIM", "BIM"],
  ["23", "Illia", "Delhoumi", "Architecte de projet", "Technique"],
  ["24", "Riadh", "Benharira", "Conducteur de travaux", "Chantier"],
  ["25", "Nawal", "Boukhezzar", "Architecte paysagiste", "Urbanisme"],
  ["26", "Rania", "Ali Ou Salah", "Assistante de direction", "Administration"],
];

const SITE_NAMES = [
  "Casbah d'Alger — Lot 33",
  "Citadelle d'Alger — Poudrière",
  "Fort de Mers El Kébir",
  "Villa Sesini",
  "Hôpital 60 lits — Rouisset",
  "Lycée 1000 — Meftah",
];

function iso(daysAgo: number, hour = 9, minute = 0) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

function dateKey(daysAgo: number) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

function buildEmployees(): Employee[] {
  const r = rng(42);
  return PEOPLE.map(([employeeNumber, firstName, lastName, role, department], i) => {
    const attendanceRate = 88 + Math.round(r() * 11);
    return {
      id: `emp-${String(i + 1).padStart(3, "0")}`,
      employeeNumber,
      firstName,
      lastName,
      role,
      department,
      email: `${firstName.split(" ")[0]!.toLowerCase()}.${lastName.toLowerCase().replace(/[^a-z]/g, "")}@archimed.dz`,
      phone: `+213 5${5 + (i % 4)} ${10 + i} ${20 + i} ${30 + i}`,
      photo: PHOTOS[i % PHOTOS.length]!,
      hiredAt: dateKey(220 + Math.round(r() * 1600)),
      status: i === 4 ? "leave" : i === 17 ? "inactive" : "active",
      site: SITE_NAMES[i % SITE_NAMES.length]!,
      monthHours: 128 + Math.round(r() * 42),
      yearHours: 1180 + Math.round(r() * 420),
      attendanceRate,
      lateCount: Math.round(r() * 6),
      absenceCount: Math.round(r() * 3),
      justifiedCount: Math.round(r() * 4),
      contract: i % 7 === 0 ? "CDD" : i % 11 === 0 ? "Freelance" : "CDI",
    };
  });
}

function buildAttendance(employees: Employee[]): AttendanceRecord[] {
  const r = rng(1337);
  const records: AttendanceRecord[] = [];
  for (let day = 0; day < 30; day++) {
    const d = new Date();
    d.setDate(d.getDate() - day);
    if (d.getDay() === 0 || d.getDay() === 6) continue;
    for (const emp of employees) {
      const roll = r();
      let status: AttendanceStatus = "present";
      if (roll > 0.94) status = "absent";
      else if (roll > 0.86) status = "late";
      else if (roll > 0.82) status = "justified";
      const lateMin = status === "late" ? 12 + Math.round(r() * 45) : 0;
      const hours = status === "absent" ? 0 : Number((7.2 + r() * 1.6 - lateMin / 60).toFixed(2));
      records.push({
        id: `att-${emp.id}-${day}`,
        employeeId: emp.id,
        date: dateKey(day),
        checkIn: status === "absent" ? null : `0${8 + (lateMin > 0 ? 1 : 0)}:${String(lateMin || 45).padStart(2, "0")}`,
        checkOut: status === "absent" ? null : `1${7 + Math.round(r())}:${String(10 + Math.round(r() * 45)).padStart(2, "0")}`,
        hours: Math.max(0, hours),
        status,
        site: emp.site,
        comment:
          status === "justified"
            ? "Justificatif médical transmis aux RH"
            : status === "late"
              ? `Retard de ${lateMin} min — transport`
              : undefined,
      });
    }
  }
  return records;
}

function buildSites(employees: Employee[]): Site[] {
  const coords: Array<[number, number, string, string]> = [
    [36.7853, 3.0603, "Alger", "Algérie"],
    [36.7876, 3.0596, "Alger", "Algérie"],
    [35.7297, -0.7092, "Oran", "Algérie"],
    [36.7626, 3.043, "Alger", "Algérie"],
    [31.9497, 5.3255, "Ouargla", "Algérie"],
    [36.4703, 2.8277, "Blida", "Algérie"],
  ];
  const images = [
    ARCHI_IMAGES.tower,
    ARCHI_IMAGES.studio,
    ARCHI_IMAGES.museum,
    ARCHI_IMAGES.facade,
    ARCHI_IMAGES.siteWork,
    ARCHI_IMAGES.urban,
  ];
  const statuses: Site["status"][] = ["active", "active", "study", "active", "paused", "delivered"];
  const priorities: Site["priority"][] = ["haute", "normale", "normale", "critique", "basse", "normale"];
  return SITE_NAMES.map((name, i) => ({
    id: `site-${i + 1}`,
    name,
    city: coords[i]![2],
    country: coords[i]![3],
    image: images[i]!,
    manager: `${employees[(i * 3) % employees.length]!.firstName} ${employees[(i * 3) % employees.length]!.lastName}`,
    team: employees.filter((e) => e.site === name).map((e) => e.id),
    progress: [72, 41, 18, 88, 55, 100][i]!,
    status: statuses[i]!,
    priority: priorities[i]!,
    lat: coords[i]![0],
    lng: coords[i]![1],
    radius: 180 + i * 40,
    startedAt: dateKey(320 - i * 30),
    deliveryAt: dateKey(-(90 + i * 45)),
  }));
}

function buildProjects(tasks: Task[], employees: Employee[]): Project[] {
  const defs: Array<[string, string, number, number, Project["status"], Project["priority"], string]> = [
    ["Tour Méridienne — Phase APD", "Groupe Verlaine", 4200000, 2870000, "conception", "haute", ARCHI_IMAGES.tower],
    ["Campus Lumière — Lot 2", "Métropole de Lyon", 8600000, 3100000, "exécution", "critique", ARCHI_IMAGES.studio],
    ["Musée des Rives", "Fondation Aubert", 12400000, 1450000, "cadrage", "normale", ARCHI_IMAGES.museum],
    ["Résidence Palissade", "Nexity Habitat", 3050000, 2790000, "exécution", "haute", ARCHI_IMAGES.facade],
    ["Halle Ferroviaire", "SNCF Immobilier", 5750000, 5610000, "livré", "basse", ARCHI_IMAGES.siteWork],
    ["Pavillon Nord", "Ville de Lille", 1980000, 640000, "conception", "normale", ARCHI_IMAGES.urban],
  ];
  return defs.map(([name, client, budget, spent, status, priority, image], i) => ({
    id: `proj-${i + 1}`,
    name,
    client,
    budget,
    spent,
    status,
    priority,
    manager: `${employees[i]!.firstName} ${employees[i]!.lastName}`,
    progress: Math.round((spent / budget) * 100),
    taskIds: tasks.filter((_, ti) => ti % defs.length === i).map((t) => t.id),
    dueAt: dateKey(-(45 + i * 40)),
    image,
  }));
}

function buildTasks(employees: Employee[]): Task[] {
  const defs: Array<[string, Task["column"], Task["priority"], string[]]> = [
    ["Plans d'exécution niveau R+4", "todo", "haute", ["DWG", "Exé"]],
    ["Note de calcul structure — noyau", "todo", "critique", ["Structure"]],
    ["Synthèse BIM lot fluides", "doing", "haute", ["BIM", "IFC"]],
    ["Relevé photographique chantier", "doing", "normale", ["Chantier"]],
    ["Dossier permis modificatif", "review", "critique", ["Admin", "PC"]],
    ["Carnet de détails façade", "review", "normale", ["Façade"]],
    ["Maquette physique 1/200", "done", "basse", ["Maquette"]],
    ["Chiffrage lot menuiserie", "done", "normale", ["Économie"]],
    ["Étude d'ensoleillement", "todo", "normale", ["Simulation"]],
    ["Réunion de chantier hebdo", "doing", "basse", ["Réunion"]],
    ["Validation échantillons pierre", "review", "haute", ["Matériaux"]],
    ["Rapport d'avancement mensuel", "done", "normale", ["Reporting"]],
  ];
  return defs.map(([title, column, priority, tags], i) => {
    const e = employees[(i * 2) % employees.length]!;
    return {
      id: `task-${i + 1}`,
      title,
      column,
      priority,
      assignee: `${e.firstName} ${e.lastName}`,
      assigneePhoto: e.photo,
      dueAt: dateKey(-(3 + i * 4)),
      tags,
      project: SITE_NAMES[i % SITE_NAMES.length]!,
    };
  });
}

function buildAlerts(employees: Employee[]): Alert[] {
  return [
    {
      id: "al-1",
      type: "retard",
      severity: "warning",
      title: `3 retards cumulés — ${employees[3]!.firstName} ${employees[3]!.lastName}`,
      detail: "Seuil RH de tolérance atteint sur les 30 derniers jours.",
      at: iso(0, 8, 42),
      read: false,
    },
    {
      id: "al-2",
      type: "absence",
      severity: "critical",
      title: "Absence non justifiée sur Campus Lumière",
      detail: "Aucun justificatif reçu depuis 48 h pour 2 collaborateurs.",
      at: iso(0, 10, 12),
      read: false,
    },
    {
      id: "al-3",
      type: "import",
      severity: "success",
      title: "Import pointages du 12/06 terminé",
      detail: "412 lignes intégrées, 3 doublons ignorés automatiquement.",
      at: iso(1, 18, 4),
      read: true,
    },
    {
      id: "al-4",
      type: "anomalie",
      severity: "warning",
      title: "Pointage sortie manquant",
      detail: "7 journées incomplètes détectées sur le mois en cours.",
      at: iso(2, 7, 55),
      read: true,
    },
    {
      id: "al-5",
      type: "erreur",
      severity: "critical",
      title: "Colonne inconnue dans un fichier XLSX",
      detail: "Le fichier « pointage_mai.xlsx » contient une colonne non mappée.",
      at: iso(3, 16, 30),
      read: true,
    },
    {
      id: "al-6",
      type: "retard",
      severity: "info",
      title: "Heures supplémentaires à valider",
      detail: "18 h supplémentaires en attente de validation Direction.",
      at: iso(4, 9, 20),
      read: true,
    },
  ];
}

function buildAudit(employees: Employee[]): AuditEntry[] {
  const defs: Array<[string, string, string, string, string]> = [
    ["Modification", "Employé", "Fonction", "Dessinateur", "Dessinateur projeteur"],
    ["Validation", "Présence", "Statut", "absent", "justifié"],
    ["Import", "Pointages", "Fichier", "—", "pointage_juin.xlsx"],
    ["Suppression", "Tâche", "Statut", "en cours", "supprimée"],
    ["Modification", "Chantier", "Responsable", "A. Rivière", "K. Ould"],
    ["Création", "Projet", "Budget", "—", "12 400 000 €"],
    ["Modification", "Paramètres", "Pause obligatoire", "45 min", "60 min"],
    ["Modification", "Rôle", "Permission", "Lecture", "Lecture / Écriture"],
    ["Export", "Rapport", "Format", "—", "PDF mensuel"],
    ["Modification", "Employé", "Contrat", "CDD", "CDI"],
  ];
  return defs.map(([action, entity, field, before, after], i) => {
    const e = employees[(i * 5) % employees.length]!;
    return {
      id: `audit-${i + 1}`,
      user: `${e.firstName} ${e.lastName}`,
      action,
      entity,
      field,
      before,
      after,
      at: iso(i, 9 + (i % 8), 10 + i * 3),
      ip: `92.184.${10 + i}.${40 + i * 2}`,
    };
  });
}

function buildEvents(): CalendarEvent[] {
  const defs: Array<[number, string, CalendarEvent["kind"], string]> = [
    [-1, "Revue de projet — Tour Méridienne", "réunion", "Salle Ossature, 10 h"],
    [-3, "Échéance dépôt PC modificatif", "échéance", "Musée des Rives"],
    [0, "Pointages du jour consolidés", "pointage", "18 collaborateurs"],
    [2, "Congés — N. Ferrand", "congé", "5 jours ouvrés"],
    [-6, "Livraison Halle Ferroviaire", "échéance", "Réception provisoire"],
    [4, "Réunion de chantier hebdo", "réunion", "Campus Lumière, 8 h 30"],
    [-9, "Comité de direction", "réunion", "Trimestriel"],
    [7, "Congés — H. Delcourt", "congé", "2 jours"],
    [-12, "Remise DCE lot façade", "échéance", "Résidence Palissade"],
  ];
  return defs.map(([offset, title, kind, detail], i) => ({
    id: `ev-${i + 1}`,
    title,
    date: dateKey(offset),
    kind,
    detail,
  }));
}

function buildPunches(): PunchEntry[] {
  return [
    { id: "p1", kind: "arrivée", at: iso(0, 8, 42), site: "Tour Méridienne", accuracy: 8, inside: true },
    { id: "p2", kind: "départ", at: iso(1, 17, 58), site: "Tour Méridienne", accuracy: 12, inside: true },
    { id: "p3", kind: "arrivée", at: iso(1, 8, 51), site: "Tour Méridienne", accuracy: 14, inside: true },
    { id: "p4", kind: "départ", at: iso(2, 18, 22), site: "Campus Lumière", accuracy: 26, inside: false },
    { id: "p5", kind: "arrivée", at: iso(2, 8, 39), site: "Campus Lumière", accuracy: 9, inside: true },
  ];
}

export interface DemoDataset {
  employees: Employee[];
  attendance: AttendanceRecord[];
  sites: Site[];
  projects: Project[];
  tasks: Task[];
  alerts: Alert[];
  audit: AuditEntry[];
  events: CalendarEvent[];
  punches: PunchEntry[];
}

let cache: DemoDataset | null = null;

/** Point d'entrée unique — remplaçable par des appels backend un à un. */
export function getDataset(): DemoDataset {
  if (cache) return cache;
  const employees = buildEmployees();
  const tasks = buildTasks(employees);
  cache = {
    employees,
    attendance: buildAttendance(employees),
    sites: buildSites(employees),
    projects: buildProjects(tasks, employees),
    tasks,
    alerts: buildAlerts(employees),
    audit: buildAudit(employees),
    events: buildEvents(),
    punches: buildPunches(),
  };
  return cache;
}

export function todayKey() {
  return dateKey(0);
}

export function currency(value: number) {
  return new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(value);
}

export function initials(first: string, last: string) {
  return `${first[0] ?? ""}${last[0] ?? ""}`.toUpperCase();
}