import { CalendarClock, CheckCircle2, CircleAlert, Clock3, ListTodo, MapPin, UsersRound } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useAttendance, useEmployees, useProjects, useTasks } from "@/data/hooks";
import { useManagedSites } from "@/data/siteActions";
import { useAuth } from "@/lib/auth";

export function ArchiSiteResults({ question }: { question: string }) {
  const { data: employees = [] } = useEmployees();
  const { data: attendance = [] } = useAttendance();
  const { data: sites = [] } = useManagedSites();
  const { data: projects = [] } = useProjects();
  const { data: tasks = [] } = useTasks();
  const { canSee } = useAuth();

  const normalize = (value: unknown) => String(value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const q = normalize(question);
  const asksPresence = /\b(qui|present|presence|personne|equipe|sur place|au chantier)\b/.test(q);
  const asksTasks = /\b(tache|taches|reste|restant|restantes|a faire|retard|echeance|avancement)\b/.test(q);
  if (!asksPresence && !asksTasks) return null;

  if (!canSee("chantiers")) return <p className="text-sm text-[#eadde0]">Ton rôle ne permet pas de consulter les données des chantiers.</p>;

  const demoMode = /^demo:\s*/i.test(question.trim());
  if (demoMode) {
    const alger = q.includes("alger") && !q.includes("oran");
    const demoSite = alger ? "Chantier d’Alger — Bab Ezzouar" : "Chantier d’Oran — Bir El Djir";
    const demoCity = alger ? "Alger" : "Oran";
    const demoPeople = alger
      ? [
          { first: "Nadia", last: "Boukhalfa", role: "Cheffe de chantier", initials: "NB", time: "07:42" },
          { first: "Amine", last: "Kaci", role: "Ingénieur travaux", initials: "AK", time: "07:51" },
          { first: "Yacine", last: "Meziane", role: "Électricien", initials: "YM", time: "08:03" },
        ]
      : [
          { first: "Samir", last: "Benaïssa", role: "Chef de chantier", initials: "SB", time: "07:38" },
          { first: "Yasmine", last: "Haddad", role: "Ingénieure travaux", initials: "YH", time: "07:46" },
          { first: "Karim", last: "Mansouri", role: "Électricien", initials: "KM", time: "08:02" },
          { first: "Rania", last: "Belkacem", role: "Technicienne HSE", initials: "RB", time: "08:09" },
        ];
    const demoTasks = alger
      ? [
          { title: "Valider le plan de câblage", assignee: "Amine Kaci", status: "À vérifier", priority: "Haute", due: "Aujourd’hui", late: false },
          { title: "Installer les chemins de câbles", assignee: "Yacine Meziane", status: "En cours", priority: "Normale", due: "Aujourd’hui", late: false },
          { title: "Réceptionner les luminaires", assignee: "Nadia Boukhalfa", status: "À faire", priority: "Critique", due: "Hier", late: true },
        ]
      : [
          { title: "Terminer le coffrage du niveau 1", assignee: "Karim Mansouri", status: "En cours", priority: "Haute", due: "Aujourd’hui", late: false },
          { title: "Contrôler les réservations électriques", assignee: "Yasmine Haddad", status: "À vérifier", priority: "Normale", due: "Aujourd’hui", late: false },
          { title: "Réceptionner les matériaux", assignee: "Samir Benaïssa", status: "À faire", priority: "Critique", due: "Hier", late: true },
          { title: "Mettre à jour le plan HSE", assignee: "Rania Belkacem", status: "À faire", priority: "Haute", due: "Hier", late: true },
        ];
    const demoInitials = (first: string, last: string) => first.slice(0, 1) + last.slice(0, 1);
    const doingCount = demoTasks.filter((task) => task.status === "En cours").length;
    const reviewCount = demoTasks.filter((task) => task.status === "À vérifier").length;
    const todoCount = demoTasks.filter((task) => task.status === "À faire").length;
    const criticalCount = demoTasks.filter((task) => task.priority === "Critique").length;
    const highCount = demoTasks.filter((task) => task.priority === "Haute").length;
    const taskTotal = Math.max(1, demoTasks.length);
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[.2em] text-[#d8a4b0]">Aperçu des résultats</p>
            <h2 className="mt-1 text-xl font-semibold tracking-tight text-[#fff7f4] sm:text-2xl">{demoSite}</h2>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-[#c9b9bd]"><MapPin className="size-3.5" />{demoCity}, Algérie · Données simulées</p>
          </div>
          <span className="rounded-full border border-[#d8a4b0]/25 bg-[#7d263e]/30 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#f0c9d1]">Mode démo</span>
        </div>
        <div className="rounded-xl border border-[#d8a4b0]/20 bg-[#7d263e]/15 px-3 py-2 text-[11px] leading-relaxed text-[#efd6dc]">
          Exemple visuel uniquement : les noms, pointages et tâches ci-dessous sont fictifs et ne proviennent pas de Firestore.
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 gap-2">
          <div className="rounded-xl border border-white/10 bg-white/[.035] p-3"><UsersRound className="mb-2 size-4 text-[#d8a4b0]" /><p className="text-xl font-semibold text-[#fff7f4]">{demoPeople.length}</p><p className="mt-0.5 text-[10px] leading-tight text-[#bcaeb2]">Présents aujourd’hui</p></div>
          <div className="rounded-xl border border-white/10 bg-white/[.035] p-3"><ListTodo className="mb-2 size-4 text-[#d8a4b0]" /><p className="text-xl font-semibold text-[#fff7f4]">{demoTasks.length}</p><p className="mt-0.5 text-[10px] leading-tight text-[#bcaeb2]">Tâches ouvertes</p></div>
          <div className="rounded-xl border border-white/10 bg-white/[.035] p-3"><CircleAlert className="mb-2 size-4 text-[#d8a4b0]" /><p className="text-xl font-semibold text-[#fff7f4]">{demoTasks.filter((task) => task.late).length}</p><p className="mt-0.5 text-[10px] leading-tight text-[#bcaeb2]">En retard</p></div>
        </div>
        <div className="grid gap-3 md:grid-cols-[1.2fr_.8fr]">
          <section className="rounded-2xl border border-white/10 bg-white/[.025] p-4">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <p className="text-[10px] uppercase tracking-[.18em] text-[#bcaeb2]">Avancement opérationnel</p>
                <h3 className="mt-1 text-sm font-semibold text-[#fff7f4]">Répartition des tâches</h3>
              </div>
              <span className="rounded-full bg-white/[.06] px-2 py-1 text-[10px] text-[#c9b9bd]">{demoTasks.length} tâches</span>
            </div>
            <div className="space-y-3">
              {[
                { label: "À faire", count: todoCount, color: "#d8a0ad" },
                { label: "En cours", count: doingCount, color: "#b8758a" },
                { label: "À vérifier", count: reviewCount, color: "#8e5267" },
              ].map((item) => (
                <div key={item.label}>
                  <div className="mb-1.5 flex items-center justify-between text-[11px]">
                    <span className="text-[#e7d9dc]">{item.label}</span>
                    <span className="tabular-nums text-[#c9b9bd]">{item.count}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-white/[.07]">
                    <div className="h-full rounded-full transition-all" style={{ width: `${(item.count / taskTotal) * 100}%`, background: item.color }} />
                  </div>
                </div>
              ))}
            </div>
          </section>
          <section className="rounded-2xl border border-[#d8a0ad]/15 bg-gradient-to-br from-[#7d263e]/20 to-white/[.02] p-4">
            <p className="text-[10px] uppercase tracking-[.18em] text-[#bcaeb2]">Points de vigilance</p>
            <h3 className="mt-1 text-sm font-semibold text-[#fff7f4]">Priorités à surveiller</h3>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-white/[.08] bg-black/10 p-3">
                <CircleAlert className="mb-2 size-4 text-[#e6a0ae]" />
                <p className="text-xl font-semibold text-[#fff7f4]">{criticalCount}</p>
                <p className="text-[10px] text-[#c9b9bd]">Critiques</p>
              </div>
              <div className="rounded-xl border border-white/[.08] bg-black/10 p-3">
                <Clock3 className="mb-2 size-4 text-[#d8a4b0]" />
                <p className="text-xl font-semibold text-[#fff7f4]">{highCount}</p>
                <p className="text-[10px] text-[#c9b9bd]">Priorité haute</p>
              </div>
            </div>
            <p className="mt-3 text-[10px] leading-relaxed text-[#c9b9bd]">À traiter en premier : les tâches en retard, puis les éléments critiques ou à priorité haute.</p>
          </section>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <section className="min-w-0 rounded-2xl border border-white/10 bg-white/[.025] p-3.5 sm:p-4">
            <div className="mb-3 flex items-center justify-between gap-2"><h3 className="flex items-center gap-2 text-sm font-semibold text-[#fff7f4]"><UsersRound className="size-4 text-[#d8a4b0]" />Qui est sur site ?</h3><span className="rounded-full bg-[#7d263e]/40 px-2 py-0.5 text-xs text-[#f0c9d1]">{demoPeople.length}</span></div>
            <div className="space-y-2">
              {demoPeople.map((person) => (
                <div key={person.initials} className="flex items-center gap-2.5 rounded-xl border border-white/[.07] bg-black/10 p-2">
                  <Avatar className="size-9 border border-white/10"><AvatarFallback className="bg-[#7d263e]/45 text-[10px] text-[#fff7f4]">{demoInitials(person.first, person.last)}</AvatarFallback></Avatar>
                  <div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold text-[#fff7f4]">{person.first} {person.last}</p><p className="truncate text-[10px] text-[#bcaeb2]">{person.role}</p></div>
                  <span className="shrink-0 text-[10px] text-[#c9b9bd]">{person.time}</span>
                </div>
              ))}
            </div>
          </section>
          <section className="min-w-0 rounded-2xl border border-white/10 bg-white/[.025] p-3.5 sm:p-4">
            <div className="mb-3 flex items-center justify-between gap-2"><h3 className="flex items-center gap-2 text-sm font-semibold text-[#fff7f4]"><ListTodo className="size-4 text-[#d8a4b0]" />Tâches restantes</h3><span className="rounded-full bg-[#7d263e]/40 px-2 py-0.5 text-xs text-[#f0c9d1]">{demoTasks.length}</span></div>
            <div className="space-y-2">
              {demoTasks.map((task) => (
                <div key={task.title} className="rounded-xl border border-white/[.07] bg-black/10 p-2.5">
                  <div className="flex items-start gap-2"><span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-lg bg-[#7d263e]/35 text-[#e7b8c3]">{task.status === "En cours" ? <Clock3 className="size-3.5" /> : task.status === "À vérifier" ? <CheckCircle2 className="size-3.5" /> : <ListTodo className="size-3.5" />}</span><div className="min-w-0 flex-1"><p className="text-xs font-medium leading-snug text-[#fff7f4]">{task.title}</p><p className="mt-1 truncate text-[10px] text-[#bcaeb2]">{task.assignee} · {task.status}</p></div></div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-white/[.07] pt-2"><span className={task.priority === "Critique" || task.priority === "Haute" ? "rounded-full bg-[#7d263e]/45 px-2 py-0.5 text-[10px] text-[#f0c9d1]" : "rounded-full bg-white/[.06] px-2 py-0.5 text-[10px] text-[#c9b9bd]"}>{task.priority}</span><span className={task.late ? "flex items-center gap-1 text-[10px] text-[#e6a0ae]" : "flex items-center gap-1 text-[10px] text-[#c9b9bd]"}><CalendarClock className="size-3" />{task.late ? "En retard · " : ""}{task.due}</span></div>
                </div>
              ))}
            </div>
          </section>
        </div>
        <p className="border-t border-white/10 pt-3 text-[10px] leading-relaxed text-[#bcaeb2]">La version connectée affichera les pointages ouverts du jour et les tâches réelles associées au chantier. Ici, tout est fictif pour illustrer la présentation.</p>
      </div>
    );
  }

  const site = sites.find((item) => normalize(item.name).length > 2 && q.includes(normalize(item.name)))
    ?? sites.find((item) => normalize(item.city).length > 2 && q.includes(normalize(item.city)));
  const statusLabels: Record<string, string> = { active: "En cours", paused: "En pause", study: "À l’étude", delivered: "Livré" };
  const taskStatuses: Record<string, string> = { todo: "À faire", doing: "En cours", review: "À vérifier", done: "Terminée" };
  const priorities: Record<string, string> = { critique: "Critique", haute: "Haute", normale: "Normale", basse: "Basse" };
  const statusLabel = (status: string) => statusLabels[status] ?? status;
  const taskStatus = (status: string) => taskStatuses[status] ?? status;
  const priorityLabel = (priority: string) => priorities[priority] ?? priority;
  const initials = (firstName: string, lastName: string) => (String(firstName || "").slice(0, 1) + String(lastName || "").slice(0, 1)).toUpperCase() || "AP";
  const today = (() => {
    const d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  })();

  if (!site) {
    return (
      <div className="space-y-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[.2em] text-[#d8a4b0]">Recherche chantier</p>
          <h2 className="mt-1 text-xl font-semibold text-[#fff7f4]">De quel chantier parles-tu ?</h2>
          <p className="mt-1 text-sm text-[#c9b9bd]">Précise son nom ou sa ville pour retrouver les présences et les tâches liées.</p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {sites.filter((item) => item.status === "active").slice(0, 6).map((item) => (
            <div key={item.id} className="rounded-xl border border-white/10 bg-white/[.035] p-3">
              <div className="flex items-start gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#7d263e]/35 text-[#e7b8c3]"><MapPin className="size-4" /></span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#fff7f4]">{item.name}</p>
                  <p className="mt-0.5 text-xs text-[#bcaeb2]">{item.city}, {item.country}</p>
                  <p className="mt-2 text-[10px] uppercase tracking-wider text-[#d8a4b0]">{statusLabel(item.status)}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
        <p className="text-xs text-[#bcaeb2]">Exemple : « Qui est présent au chantier d’Oran et quelles tâches restent ? »</p>
      </div>
    );
  }

  const siteName = normalize(site.name);
  const siteCity = normalize(site.city);
  const matchesSite = (value: unknown) => {
    const text = normalize(value);
    return !!text && ((siteName.length > 2 && text.includes(siteName)) || (siteCity.length > 2 && (text === siteCity || text.includes(siteCity))));
  };

  const currentAttendance = canSee("presences") ? attendance.filter((record) =>
    String(record.date ?? "").slice(0, 10) === today && !!record.checkIn && !record.checkOut && matchesSite(record.site)
  ) : [];
  const presentIds = new Set(currentAttendance.map((record) => record.employeeId));
  const presentEmployees = employees.filter((employee) => presentIds.has(employee.id));
  const assignedEmployees = employees.filter((employee) =>
    (site.team ?? []).includes(employee.id) || matchesSite(employee.site)
  );

  const relatedProjects = projects.filter((project) => matchesSite(project.name) || matchesSite(project.location));
  const relatedProjectIds = new Set(relatedProjects.map((project) => project.id));
  const relatedProjectNames = new Set(relatedProjects.map((project) => normalize(project.name)));
  const siteTasks = canSee("taches") ? tasks.filter((task) =>
    (!!task.projectId && relatedProjectIds.has(task.projectId)) ||
    matchesSite(task.project) ||
    relatedProjectNames.has(normalize(task.project))
  ) : [];
  const openTasks = siteTasks.filter((task) => task.column !== "done");
  const overdueTasks = openTasks.filter((task) => task.dueAt && task.dueAt < today);
  const formatDue = (value: string) => {
    if (!value) return "Sans échéance";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("fr-FR", { day: "2-digit", month: "short" });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[.2em] text-[#d8a4b0]">Synthèse du chantier</p>
          <h2 className="mt-1 text-xl font-semibold tracking-tight text-[#fff7f4] sm:text-2xl">{site.name}</h2>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-[#c9b9bd]"><MapPin className="size-3.5" />{site.city}, {site.country}</p>
        </div>
        <span className="rounded-full border border-[#c77b8d]/25 bg-[#7d263e]/25 px-3 py-1.5 text-xs font-medium text-[#f0c9d1]">{statusLabel(site.status)}</span>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-xl border border-white/10 bg-white/[.035] p-3">
          <UsersRound className="mb-2 size-4 text-[#d8a4b0]" />
          <p className="text-xl font-semibold text-[#fff7f4]">{canSee("presences") ? presentEmployees.length : "—"}</p>
          <p className="mt-0.5 text-[10px] leading-tight text-[#bcaeb2]">Pointages ouverts</p>
        </div>
        <div className="rounded-xl border border-white/10 bg-white/[.035] p-3">
          <ListTodo className="mb-2 size-4 text-[#d8a4b0]" />
          <p className="text-xl font-semibold text-[#fff7f4]">{canSee("taches") ? openTasks.length : "—"}</p>
          <p className="mt-0.5 text-[10px] leading-tight text-[#bcaeb2]">Tâches ouvertes</p>
        </div>
        <div className="rounded-xl border border-white/10 bg-white/[.035] p-3">
          <CircleAlert className="mb-2 size-4 text-[#d8a4b0]" />
          <p className="text-xl font-semibold text-[#fff7f4]">{canSee("taches") ? overdueTasks.length : "—"}</p>
          <p className="mt-0.5 text-[10px] leading-tight text-[#bcaeb2]">En retard</p>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="min-w-0 rounded-2xl border border-white/10 bg-white/[.025] p-3.5 sm:p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-[#fff7f4]"><UsersRound className="size-4 text-[#d8a4b0]" />Présence actuelle</h3>
            {canSee("presences") && <span className="rounded-full bg-[#7d263e]/40 px-2 py-0.5 text-xs text-[#f0c9d1]">{presentEmployees.length}</span>}
          </div>
          {!canSee("presences") ? (
            <p className="rounded-xl bg-white/[.035] p-3 text-xs leading-relaxed text-[#c9b9bd]">L’accès au détail des pointages n’est pas autorisé pour ce rôle.</p>
          ) : presentEmployees.length ? (
            <div className="space-y-2">
              {presentEmployees.map((employee) => (
                <div key={employee.id} className="flex items-center gap-2.5 rounded-xl border border-white/[.07] bg-black/10 p-2">
                  <Avatar className="size-9 border border-white/10">
                    <AvatarImage src={employee.photo || undefined} alt="" />
                    <AvatarFallback className="bg-[#7d263e]/45 text-[10px] text-[#fff7f4]">{initials(employee.firstName, employee.lastName)}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-[#fff7f4]">{employee.firstName} {employee.lastName}</p>
                    <p className="truncate text-[10px] text-[#bcaeb2]">{employee.role || employee.department}</p>
                  </div>
                  <span className="flex shrink-0 items-center gap-1 text-[10px] text-[#b9d8c2]"><span className="size-1.5 rounded-full bg-[#8fbd9c]" />Sur site</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-white/10 p-3">
              <p className="text-xs font-medium text-[#eadde0]">Aucun pointage en cours retrouvé aujourd’hui.</p>
              <p className="mt-1 text-[11px] leading-relaxed text-[#bcaeb2]">{assignedEmployees.length} collaborateur(s) rattaché(s) à l’équipe du chantier. Cela ne confirme pas leur présence physique.</p>
            </div>
          )}
        </section>

        <section className="min-w-0 rounded-2xl border border-white/10 bg-white/[.025] p-3.5 sm:p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-[#fff7f4]"><ListTodo className="size-4 text-[#d8a4b0]" />Tâches restantes</h3>
            {canSee("taches") && <span className="rounded-full bg-[#7d263e]/40 px-2 py-0.5 text-xs text-[#f0c9d1]">{openTasks.length}</span>}
          </div>
          {!canSee("taches") ? (
            <p className="rounded-xl bg-white/[.035] p-3 text-xs leading-relaxed text-[#c9b9bd]">L’accès aux tâches n’est pas autorisé pour ce rôle.</p>
          ) : openTasks.length ? (
            <div className="space-y-2">
              {openTasks.map((task) => (
                <div key={task.id} className="rounded-xl border border-white/[.07] bg-black/10 p-2.5">
                  <div className="flex items-start gap-2">
                    <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-lg bg-[#7d263e]/35 text-[#e7b8c3]">
                      {task.column === "doing" ? <Clock3 className="size-3.5" /> : task.column === "review" ? <CheckCircle2 className="size-3.5" /> : <ListTodo className="size-3.5" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium leading-snug text-[#fff7f4]">{task.title}</p>
                      <p className="mt-1 truncate text-[10px] text-[#bcaeb2]">{task.assignee || "Non attribuée"} · {taskStatus(task.column)}</p>
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-white/[.07] pt-2">
                    <span className={task.priority === "critique" || task.priority === "haute" ? "rounded-full bg-[#7d263e]/45 px-2 py-0.5 text-[10px] text-[#f0c9d1]" : "rounded-full bg-white/[.06] px-2 py-0.5 text-[10px] text-[#c9b9bd]"}>{priorityLabel(task.priority)}</span>
                    <span className="flex items-center gap-1 text-[10px] text-[#c9b9bd]"><CalendarClock className="size-3" />{formatDue(task.dueAt)}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-white/10 p-3">
              <p className="text-xs font-medium text-[#eadde0]">Aucune tâche ouverte associée à ce chantier.</p>
              <p className="mt-1 text-[11px] leading-relaxed text-[#bcaeb2]">Les tâches sont reliées via leur projet ou leur libellé de chantier dans les données disponibles.</p>
            </div>
          )}
        </section>
      </div>

      <div className="flex items-start gap-2 border-t border-white/10 pt-3 text-[10px] leading-relaxed text-[#bcaeb2]">
        <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-[#d8a4b0]" />
        <p>Basé sur les pointages ouverts du jour et les tâches enregistrées dans ArchiPoint. Une équipe affectée ne signifie pas nécessairement que ses membres sont présents sur site.</p>
      </div>
    </div>
  );
}
