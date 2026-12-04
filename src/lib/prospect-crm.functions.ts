import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { logProspectActivity } from "./prospect-activity.server";
import { PROSPECT_STATUS_VALUES } from "./prospects-shared";

const statusEnum = z.enum(PROSPECT_STATUS_VALUES);
const opportunityEnum = z.enum(["vente_directe", "sous_traitance", "les_deux"]);
const taskTypeEnum = z.enum(["appeler", "email", "relance", "rdv", "visite", "devis", "autre"]);
const priorityEnum = z.enum(["basse", "normale", "haute", "urgente"]);

export const listProspectCrm = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const PAGE_SIZE = 1000;

    const allProspects = [];
    for (let from = 0; ; from += PAGE_SIZE) {
      const { data, error } = await context.supabase
        .from("prospects")
        .select("id,company_name,sector,city,postal_code,email,phone,score,status,opportunity_type,loss_reason,do_not_contact,do_not_contact_reason,website,outreach_sent_at,created_at,updated_at")
        .order("score", { ascending: false })
        .order("created_at", { ascending: false })
        .range(from, from + PAGE_SIZE - 1);
      if (error) throw new Error(error.message);
      allProspects.push(...(data ?? []));
      if (!data || data.length < PAGE_SIZE) break;
    }

    const allTasks = [];
    for (let from = 0; ; from += PAGE_SIZE) {
      const { data, error } = await context.supabase
        .from("prospect_tasks")
        .select("id,prospect_id,title,task_type,due_at,priority,completed_at,created_at,updated_at")
        .order("completed_at", { ascending: true, nullsFirst: true })
        .order("due_at", { ascending: true, nullsFirst: false })
        .range(from, from + PAGE_SIZE - 1);
      if (error) throw new Error(error.message);
      allTasks.push(...(data ?? []));
      if (!data || data.length < PAGE_SIZE) break;
    }

    const allActivities = [];
    for (let from = 0; ; from += PAGE_SIZE) {
      const { data, error } = await context.supabase
        .from("prospect_activities")
        .select("id,prospect_id,activity_type,title,body,occurred_at,created_by,metadata,created_at")
        .order("occurred_at", { ascending: false })
        .range(from, from + PAGE_SIZE - 1);
      if (error) throw new Error(error.message);
      allActivities.push(...(data ?? []));
      if (!data || data.length < PAGE_SIZE) break;
    }

    return {
      prospects: allProspects,
      tasks: allTasks,
      activities: allActivities,
      kpis: buildKpis(allProspects),
    };
  });

export const listTodayProspectTasks = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const parisParts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Paris",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const year = Number(parisParts.find((part) => part.type === "year")?.value);
    const month = Number(parisParts.find((part) => part.type === "month")?.value);
    const day = Number(parisParts.find((part) => part.type === "day")?.value);
    const offset = new Intl.DateTimeFormat("en-US", {
      timeZone: "Europe/Paris",
      timeZoneName: "longOffset",
      hour: "2-digit",
    })
      .formatToParts(new Date())
      .find((part) => part.type === "timeZoneName")?.value
      ?.replace("GMT", "") || "+01:00";
    const start = new Date(
      `${year.toString().padStart(4, "0")}-${month.toString().padStart(2, "0")}-${day.toString().padStart(2, "0")}T00:00:00${offset}`,
    );
    const nextParisDay = new Date(Date.UTC(year, month - 1, day + 1));
    const nextYear = nextParisDay.getUTCFullYear();
    const nextMonth = nextParisDay.getUTCMonth() + 1;
    const nextDay = nextParisDay.getUTCDate();
    const endOffset = new Intl.DateTimeFormat("en-US", {
      timeZone: "Europe/Paris",
      timeZoneName: "longOffset",
      hour: "numeric",
    })
      .formatToParts(new Date(nextParisDay.getTime() + 12 * 60 * 60 * 1000))
      .find((part) => part.type === "timeZoneName")?.value
      ?.replace("GMT", "") || offset;
    const end = new Date(
      `${nextYear.toString().padStart(4, "0")}-${nextMonth.toString().padStart(2, "0")}-${nextDay.toString().padStart(2, "0")}T00:00:00${endOffset}`,
    );

    const PAGE_SIZE = 1000;
    const tasks = [];
    for (let from = 0; ; from += PAGE_SIZE) {
      const { data, error } = await context.supabase
        .from("prospect_tasks")
        .select("id,prospect_id,title,task_type,due_at,priority,completed_at")
        .or(`completed_at.is.null,completed_at.gte.${start.toISOString()}`)
        .lt("due_at", end.toISOString())
        .order("due_at", { ascending: true, nullsFirst: false })
        .range(from, from + PAGE_SIZE - 1);
      if (error) throw new Error(error.message);
      tasks.push(...(data ?? []));
      if (!data || data.length < PAGE_SIZE) break;
    }

    const prospectIds = [...new Set(tasks.map((task) => task.prospect_id))];
    const { data: prospects, error: prospectError } = prospectIds.length
      ? await context.supabase
          .from("prospects")
          .select("id,company_name,city,status,do_not_contact")
          .in("id", prospectIds)
      : { data: [], error: null };
    if (prospectError) throw new Error(prospectError.message);

    const byId = new Map((prospects ?? []).map((prospect) => [prospect.id, prospect]));
    return tasks.map((task) => ({
      ...task,
      prospect: byId.get(task.prospect_id) ?? null,
    }));
  });

export const getProspectCrmDetail = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const [{ data: prospect, error: prospectError }, { data: tasks, error: tasksError }, { data: activities, error: activitiesError }] =
      await Promise.all([
        context.supabase.from("prospects").select("*").eq("id", data.id).maybeSingle(),
        context.supabase
          .from("prospect_tasks")
          .select("*")
          .eq("prospect_id", data.id)
          .order("completed_at", { ascending: true, nullsFirst: true })
          .order("due_at", { ascending: true, nullsFirst: false }),
        context.supabase
          .from("prospect_activities")
          .select("*")
          .eq("prospect_id", data.id)
          .order("occurred_at", { ascending: false })
          .limit(100),
      ]);

    if (prospectError) throw new Error(prospectError.message);
    if (!prospect) throw new Error("Prospect introuvable.");
    if (tasksError) throw new Error(tasksError.message);
    if (activitiesError) throw new Error(activitiesError.message);

    return { prospect, tasks: tasks ?? [], activities: activities ?? [] };
  });

export const createProspectTask = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({
      prospectId: z.string().uuid(),
      title: z.string().trim().min(2).max(200),
      taskType: taskTypeEnum,
      dueAt: z.string().datetime().nullable().optional(),
      priority: priorityEnum,
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: task, error } = await context.supabase
      .from("prospect_tasks")
      .insert({
        prospect_id: data.prospectId,
        title: data.title,
        task_type: data.taskType,
        due_at: data.dueAt ?? null,
        priority: data.priority,
        created_by: context.userId,
      })
      .select("*")
      .single();

    if (error) throw new Error(error.message);

    await logProspectActivity(context.supabase, {
      prospectId: data.prospectId,
      type: "tache",
      title: "Tâche créée : " + data.title,
      metadata: { taskId: task.id, taskType: data.taskType, priority: data.priority },
      createdBy: context.userId,
      dedupeKey: "task-created-" + task.id,
    });

    return task;
  });

export const completeProspectTask = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: task, error: readError } = await context.supabase
      .from("prospect_tasks")
      .select("id,prospect_id,title,completed_at")
      .eq("id", data.id)
      .maybeSingle();
    if (readError) throw new Error(readError.message);
    if (!task) throw new Error("Tâche introuvable.");

    if (!task.completed_at) {
      const completedAt = new Date().toISOString();
      const { error } = await context.supabase
        .from("prospect_tasks")
        .update({ completed_at: completedAt })
        .eq("id", data.id);
      if (error) throw new Error(error.message);

      await logProspectActivity(context.supabase, {
        prospectId: task.prospect_id,
        type: "tache",
        title: "Tâche terminée : " + task.title,
        metadata: { taskId: task.id, completedAt },
        createdBy: context.userId,
        dedupeKey: "task-completed-" + task.id,
      });
    }

    return { ok: true };
  });

export const deleteProspectTask = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("prospect_tasks").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const addProspectNote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({
      prospectId: z.string().uuid(),
      body: z.string().trim().min(2).max(4000),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await logProspectActivity(context.supabase, {
      prospectId: data.prospectId,
      type: "note",
      title: "Note commerciale",
      body: data.body,
      createdBy: context.userId,
    });
    return { ok: true };
  });

export const updateProspectOpportunityType = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ id: z.string().uuid(), opportunityType: opportunityEnum.nullable() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("prospects")
      .update({ opportunity_type: data.opportunityType })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const setProspectDoNotContact = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({
      id: z.string().uuid(),
      doNotContact: z.boolean(),
      reason: z.string().trim().max(500).nullable().optional(),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("prospects")
      .update({
        do_not_contact: data.doNotContact,
        do_not_contact_reason: data.doNotContact
          ? data.reason || "Blocage manuel depuis le CRM"
          : null,
      })
      .eq("id", data.id);
    if (error) throw new Error(error.message);

    await logProspectActivity(context.supabase, {
      prospectId: data.id,
      type: "changement_statut",
      title: data.doNotContact
        ? "Prospect marqué « ne pas contacter »"
        : "Prospect réactivé pour contact",
      body: data.doNotContact ? data.reason || null : null,
      createdBy: context.userId,
      dedupeKey: "do-not-contact-" + data.id + "-" + data.doNotContact,
    });
    return { ok: true };
  });

export const updateProspectLossReason = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ id: z.string().uuid(), lossReason: z.string().trim().max(500).nullable() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("prospects")
      .update({ loss_reason: data.lossReason || null })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

function buildKpis(rows: Array<{ status: string }>) {
  const total = rows.length;
  const count = (statuses: string[]) => rows.filter((row) => statuses.includes(row.status)).length;
  const contacted = count([
    "contacte",
    "reponse_recue",
    "interesse",
    "rdv_a_prendre",
    "rdv_effectue",
    "visite_technique",
    "devis_envoye",
    "negociation",
    "converti",
  ]);

  return {
    total,
    aContacter: count(["a_contacter"]),
    contactes: contacted,
    reponses: count(["reponse_recue"]),
    interesses: count(["interesse"]),
    rdv: count(["rdv_a_prendre", "rdv_effectue"]),
    devis: count(["devis_envoye"]),
    gagnes: count(["converti"]),
    perdus: count(["perdu"]),
    contactRate: total === 0 ? null : Math.round((contacted / total) * 100),
  };
}

void statusEnum;
