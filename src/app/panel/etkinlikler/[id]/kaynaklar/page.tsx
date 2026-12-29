import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { ActionForm } from "../../../../../components/action-form";
import { DateField } from "../../../../../components/date-field";
import { EventNav } from "../../../../../components/event-nav";
import { ScopeFields } from "../../../../../components/scope-fields";
import { Shell } from "../../../../../components/shell";
import { getDb } from "../../../../../db/client";
import { cateringPlans, eventRoles, inventoryAllocations, inventoryItems, organizerTasks, teamGenerations, teams, users, workspaceAllocations, workspaces } from "../../../../../db/schema";
import { organizerPage } from "../../../../../modules/events/guard";
import { resourceAction } from "../../../../../modules/operations/actions";

const states = { open: "Açık", in_progress: "Sürüyor", done: "Tamamlandı" };

export default async function ResourcesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id, event, actor } = await organizerPage(params);
  const db = getDb();
  const [items, loans, spaces, bookings, meals, tasks, squad, organizers] = await Promise.all([
    db.select({ id: inventoryItems.id, name: inventoryItems.name, quantity: inventoryItems.quantity, description: inventoryItems.description,
      out: sql<number>`(select coalesce(sum(a.quantity), 0)::int from inventory_allocations a where a.inventory_id = inventory_items.id and a.returned_at is null)` })
      .from(inventoryItems).where(eq(inventoryItems.eventId, id)).orderBy(asc(inventoryItems.name)),
    db.select({ id: inventoryAllocations.id, quantity: inventoryAllocations.quantity, item: inventoryItems.name, team: teams.name }).from(inventoryAllocations)
      .innerJoin(inventoryItems, eq(inventoryItems.id, inventoryAllocations.inventoryId)).innerJoin(teams, eq(teams.id, inventoryAllocations.teamId))
      .where(and(eq(inventoryAllocations.eventId, id), isNull(inventoryAllocations.returnedAt))).orderBy(asc(teams.name)),
    db.select().from(workspaces).where(eq(workspaces.eventId, id)).orderBy(asc(workspaces.name)),
    db.select({ id: workspaceAllocations.id, space: workspaces.name, team: teams.name, startsAt: workspaceAllocations.startsAt, endsAt: workspaceAllocations.endsAt }).from(workspaceAllocations)
      .innerJoin(workspaces, eq(workspaces.id, workspaceAllocations.workspaceId)).innerJoin(teams, eq(teams.id, workspaceAllocations.teamId))
      .where(eq(workspaceAllocations.eventId, id)).orderBy(asc(workspaceAllocations.startsAt)).limit(100),
    db.select().from(cateringPlans).where(eq(cateringPlans.eventId, id)).orderBy(asc(cateringPlans.scheduledAt)).limit(100),
    db.select({ task: organizerTasks, name: users.name }).from(organizerTasks).innerJoin(users, eq(users.id, organizerTasks.assignedTo))
      .where(eq(organizerTasks.eventId, id)).orderBy(sql`${organizerTasks.state} = 'done'`, sql`${organizerTasks.dueAt} asc nulls last`).limit(100),
    db.select({ id: teams.id, name: teams.name }).from(teams).innerJoin(teamGenerations, eq(teamGenerations.id, teams.generationId))
      .where(and(eq(teams.eventId, id), eq(teamGenerations.state, "published"))).orderBy(asc(teams.name)),
    db.select({ id: users.id, name: users.name }).from(eventRoles).innerJoin(users, eq(users.id, eventRoles.userId))
      .where(and(eq(eventRoles.eventId, id), eq(eventRoles.role, "organizer"), isNull(eventRoles.revokedAt), eq(users.active, true))),
  ]);
  const scope = (task: string) => <ScopeFields eventId={id} task={task} />;
  const time = (date: Date) => date.toLocaleString("tr-TR", { timeZone: event.timezone, dateStyle: "short", timeStyle: "short" });
  const teamSelect = <label>Takım<select name="teamId">{squad.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}</select></label>;

  return <Shell signedIn><h1 className="page-title">Kaynaklar ve görevler</h1><EventNav id={id} current="/kaynaklar" />
    <div className="grid-cards">
      <section className="card"><h2>Görevler</h2><ActionForm action={resourceAction} label="Görev ekle">{scope("todo")}
        <label>Görev<input name="title" required /></label><label>Açıklama<textarea name="description" maxLength={1000} /></label>
        <label>Sorumlu<select name="assignedTo" defaultValue={actor.userId}>{organizers.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
        <DateField name="dueAt" label="Son tarih (isteğe bağlı)" timeZone={event.timezone} required={false} /></ActionForm>
        <ul className="list">{tasks.map(({ task, name }) => <li key={task.id}>{task.title} <span className="status-pill" data-state={task.state}>{states[task.state]}</span>
          <small>{name}{task.dueAt && ` · ${time(task.dueAt)}`}{task.description && ` · ${task.description}`}</small>
          {task.state !== "done" && <ActionForm action={resourceAction} label={task.state === "open" ? "Başlat" : "Tamamla"}>{scope("todo-state")}<ScopeFields todoId={task.id} state={task.state === "open" ? "in_progress" : "done"} /></ActionForm>}</li>)}</ul></section>
      <section className="card"><h2>Envanter</h2><ActionForm action={resourceAction} label="Envanteri kaydet">{scope("item")}
        <label>Malzeme<input name="name" required /></label><label>Toplam adet<input name="quantity" type="number" min={0} required /></label><label>Açıklama<input name="description" /></label></ActionForm>
        <ul className="list">{items.map((item) => <li key={item.id}>{item.name}<small>{item.quantity - item.out} / {item.quantity} depoda{item.description && ` · ${item.description}`}</small></li>)}</ul></section>
      {!!items.length && !!squad.length && <section className="card"><h2>Zimmet</h2><ActionForm action={resourceAction} label="Takıma ver">{scope("lend")}
        <label>Malzeme<select name="inventoryId">{items.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.quantity - item.out} uygun</option>)}</select></label>{teamSelect}
        <label>Adet<input name="quantity" type="number" min={1} defaultValue={1} required /></label></ActionForm>
        <ul className="list">{loans.map((loan) => <li key={loan.id}>{loan.team} · {loan.quantity} {loan.item}<ActionForm action={resourceAction} label="Geri alındı">{scope("return")}<ScopeFields allocationId={loan.id} /></ActionForm></li>)}</ul></section>}
      <section className="card"><h2>Çalışma alanları</h2><ActionForm action={resourceAction} label="Alanı kaydet">{scope("workspace")}
        <label>Ad<input name="name" required /></label><label>Yer<input name="location" required /></label><label>Kapasite (kişi)<input name="capacity" type="number" min={1} required /></label></ActionForm>
        <ul className="list">{spaces.map((space) => <li key={space.id}>{space.name}<small>{space.location} · {space.capacity} kişi</small></li>)}</ul></section>
      {!!spaces.length && !!squad.length && <section className="card"><h2>Alan ayır</h2><ActionForm action={resourceAction} label="Alanı ayır">{scope("book")}
        <label>Alan<select name="workspaceId">{spaces.map((space) => <option key={space.id} value={space.id}>{space.name}</option>)}</select></label>{teamSelect}
        <DateField name="startsAt" label="Başlangıç" timeZone={event.timezone} /><DateField name="endsAt" label="Bitiş" timeZone={event.timezone} /></ActionForm>
        <ul className="list">{bookings.map((row) => <li key={row.id}>{row.team} · {row.space}<small>{time(row.startsAt)} – {time(row.endsAt)}</small>
          <ActionForm action={resourceAction} label="Kaldır" confirm="Alan ayrımı kaldırılsın mı?">{scope("unbook")}<ScopeFields allocationId={row.id} /></ActionForm></li>)}</ul></section>}
      <section className="card"><h2>Yemek planı</h2><ActionForm action={resourceAction} label="Öğün ekle">{scope("catering")}
        <label>Öğün<input name="label" required /></label><DateField name="scheduledAt" label="Zaman" timeZone={event.timezone} />
        <label>Kişi sayısı<input name="servings" type="number" min={1} required /></label><label>Not<input name="notes" placeholder="Vejetaryen, alerji sayısı" /></label></ActionForm>
        <ul className="list">{meals.map((meal) => <li key={meal.id}>{meal.label} · {meal.servings} kişi<small>{time(meal.scheduledAt)}{meal.notes && ` · ${meal.notes}`}</small></li>)}</ul></section>
    </div></Shell>;
}
