import Image from "next/image";
import { and, desc, eq, gte, inArray, isNull, lt } from "drizzle-orm";
import { headers } from "next/headers";
import Link from "next/link";
import { z } from "zod";
import { Shell } from "../../../components/shell";
import { ActionForm } from "../../../components/action-form";
import { getDb } from "../../../db/client";
import {
  eventRoles, events, files, mediaAlbums, mediaAssets, mediaComments, mediaLikes, mediaPosts,
  mediaReports, mediaTags, teamGenerations, teams, users,
} from "../../../db/schema";
import { getActor } from "../../../modules/identity/access";
import { privileges } from "../../../modules/community/rules";
import { wallAction } from "../../../modules/community/wall";
import { Live } from "./live";
import styles from "./wall.module.css";

type Params = Record<string, string | string[] | undefined>;
export default async function WallPage({ searchParams }: { searchParams: Promise<Params> }) {
  const q = await searchParams;
  const actor = await getActor(await headers());
  const db = getDb();
  const entries = await db.select({ id: events.id, title: events.title }).from(events)
    .where(eq(events.status, "published")).orderBy(desc(events.year), events.title);
  const eventId = entries.find(e => e.id === q.event)?.id ?? entries.find(e => privileges(actor, e.id).member)?.id ?? entries[0]?.id;
  if (!eventId) return <Shell signedIn={!!actor}><h1 className="page-title">Paylaşım duvarı</h1><p>Açık etkinlik yok.</p></Shell>;
  const { member, moderator, contribute } = privileges(actor, eventId);
  const live = q.mode === "live";
  const review = moderator && q.mode === "review";
  const day = z.iso.date().safeParse(q.day).data;
  const start = day && new Date(day + "T00:00:00+03:00");
  const albums = await db.selectDistinct({ id: mediaAlbums.id, name: mediaAlbums.name }).from(mediaAlbums)
    .innerJoin(mediaPosts, eq(mediaPosts.albumId, mediaAlbums.id))
    .where(and(eq(mediaAlbums.eventId, eventId), member ? undefined : eq(mediaAlbums.visibility, "public"),
      review ? undefined : eq(mediaPosts.state, "published"), member ? undefined : eq(mediaPosts.visibility, "public")));
  const album = albums.find(a => a.id === q.album)?.id;
  const page = z.coerce.number().int().min(1).max(10000).safeParse(q.page).data ?? 1;
  const params = new URLSearchParams({ event: eventId, day: day ?? "", album: album ?? "", mode: live ? "live" : review ? "review" : "" });
  const posts = await db.select({ post: mediaPosts, author: users.name, asset: mediaAssets.id, mime: files.mimeType })
    .from(mediaPosts).innerJoin(users, eq(users.id, mediaPosts.authorId))
    .innerJoin(mediaAssets, and(eq(mediaAssets.postId, mediaPosts.id), eq(mediaAssets.position, 0)))
    .innerJoin(files, eq(files.id, mediaAssets.fileId))
    .where(and(eq(mediaPosts.eventId, eventId), review ? undefined : eq(mediaPosts.state, "published"),
      member ? undefined : eq(mediaPosts.visibility, "public"), album ? eq(mediaPosts.albumId, album) : undefined,
      start ? gte(mediaPosts.createdAt, start) : undefined, start ? lt(mediaPosts.createdAt, new Date(+start + 86400000)) : undefined))
    .orderBy(desc(mediaPosts.createdAt), mediaPosts.id).limit(13).offset((page - 1) * 12);
  const ids = posts.map(p => p.post.id);
  const [people, groups, likes, comments, tags, reports] = await Promise.all([
    contribute && !live ? db.selectDistinct({ id: users.id, name: users.name }).from(eventRoles).innerJoin(users, eq(users.id, eventRoles.userId))
      .where(and(eq(eventRoles.eventId, eventId), isNull(eventRoles.revokedAt), eq(users.active, true), inArray(eventRoles.role, ["participant", "organizer"]))) : [],
    contribute && !live ? db.select({ id: teams.id, name: teams.name }).from(teams).innerJoin(teamGenerations, eq(teamGenerations.id, teams.generationId))
      .where(and(eq(teams.eventId, eventId), eq(teamGenerations.state, "published"))) : [],
    db.select().from(mediaLikes).where(inArray(mediaLikes.postId, ids)),
    live ? [] : db.select({ comment: mediaComments, name: users.name }).from(mediaComments).innerJoin(users, eq(users.id, mediaComments.userId))
      .where(and(inArray(mediaComments.postId, ids), eq(mediaComments.hidden, false))).orderBy(mediaComments.createdAt),
    db.select({ id: mediaTags.id, postId: mediaTags.postId, person: users.name, team: teams.name }).from(mediaTags)
      .leftJoin(users, eq(users.id, mediaTags.userId)).leftJoin(teams, eq(teams.id, mediaTags.teamId)).where(inArray(mediaTags.postId, ids)),
    review ? db.select().from(mediaReports).where(and(inArray(mediaReports.postId, ids), eq(mediaReports.status, "open"))) : [],
  ]);
  const scope = <input type="hidden" name="eventId" value={eventId} />;
  return <Shell signedIn={!!actor} wide>
    <div className={styles.wall}>
      <h1 className="page-title">Paylaşım duvarı</h1>
      {live && <><Live /><Link href={"?event=" + eventId}>Duvara dön</Link></>}
      {!live && <form className={"form " + styles.filters}>
        <label>Etkinlik<select name="event" defaultValue={eventId}>{entries.map(e => <option key={e.id} value={e.id}>{e.title}</option>)}</select></label>
        <label>Albüm<select name="album" defaultValue={album}><option value="">Tümü</option>{albums.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
        <label>Tarih<input type="date" name="day" defaultValue={day} /></label>
        <label>Görünüm<select name="mode" defaultValue={review ? "review" : ""}><option value="">Yayımlananlar</option>
          <option value="live">Canlı ekran</option>{moderator && <option value="review">Moderasyon</option>}</select></label>
        <button className="button">Göster</button>
      </form>}
      {contribute && !live && <details className="card"><summary>Fotoğraf veya video paylaş · {entries.find(e => e.id === eventId)?.title}</summary>
        <ActionForm action={wallAction} label="İncelemeye gönder">
          {scope}<input type="hidden" name="action" value="post" />
          <label>JPEG, PNG, WebP veya MP4 · En fazla 10 MB<input type="file" name="file" accept="image/jpeg,image/png,image/webp,video/mp4" required /></label>
          <label>Açıklama<textarea name="body" required maxLength={500} /></label>
          <label>Görünürlük<select name="visibility"><option value="event">Etkinliğe özel</option><option value="public">Herkese açık</option></select></label>
          <label>Albüm<input name="album" list="albums" maxLength={64} placeholder="Mevcut albümü seç veya yeni ad yaz" /></label>
          <datalist id="albums">{albums.map(a => <option key={a.id} value={a.name} />)}</datalist>
          <label>Kişi etiketi<select name="person"><option value="">Yok</option>{people.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <label>Takım etiketi<select name="team"><option value="">Yok</option>{groups.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
        </ActionForm>
      </details>}
      {!posts.length && <p>Bu seçimde gönderi yok.</p>}
      <div className="grid-cards">{posts.slice(0, 12).map(({ post, author, asset, mime }) => {
        const src = "/panel/duvar/medya?id=" + asset;
        const hearts = likes.filter(l => l.postId === post.id);
        const flags = reports.filter(r => r.postId === post.id);
        function control(action: string, label: string, commentId?: string) {
          return <ActionForm action={wallAction} label={label}>
            {scope}<input type="hidden" name="action" value={action} /><input type="hidden" name="postId" value={post.id} />
            {commentId && <input type="hidden" name="commentId" value={commentId} />}
            {["report", "comment"].includes(action) && <label>{action === "report" ? "Bildirim nedeni" : "Yorum"}<input name="body" required maxLength={500} /></label>}
          </ActionForm>;
        }
        return <article className="card" key={post.id}>
          <h2>{author}</h2>
          <small>{post.createdAt.toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul" })} · {post.visibility === "public" ? "Herkese açık" : "Etkinliğe özel"} · ♥ {hearts.length}</small>
          {mime === "video/mp4" ? <video controls preload="metadata" src={src} muted={live} autoPlay={live} loop={live} /> : <Image src={src} unoptimized width={1200} height={800} style={{ height: "auto" }} alt={post.caption} />}
          <p>{post.caption}</p>
          <small>{albums.find(a => a.id === post.albumId)?.name} {tags.filter(t => t.postId === post.id).map(t => <span key={t.id}>@{t.person ?? t.team} </span>)}</small>
          {review && <>
            <p>{{ pending: "Onay bekliyor", published: "Yayında", hidden: "Gizli" }[post.state]}</p>
            {flags.map(r => <p key={r.id}>⚑ {r.commentId ? "Yorum" : "Gönderi"} · {r.reason}</p>)}
            <div className={styles.tools}>
              {post.state !== "published" && control("publish", "Yayımla")}
              {post.state !== "hidden" && control("hide", "Gizle")}
              {!!flags.length && control("dismiss", "Bildirimleri kapat")}
            </div>
          </>}
          {!live && <>
            {member && post.state === "published" && <div className={styles.tools}>
              {control("like", hearts.some(l => l.userId === actor?.userId) ? "Beğeniyi geri al" : "Beğen")}
              <details><summary>Bildir</summary>{control("report", "Bildir")}</details>
            </div>}
            {comments.filter(c => c.comment.postId === post.id).map(({ comment, name }) => <div key={comment.id}>
              <p><strong>{name}</strong> · {comment.body}</p>
              {flags.some(f => f.commentId === comment.id) && <small>⚑ Bildirildi</small>}
              {review ? control("remove", "Yorumu gizle", comment.id) : member && <details><summary>Yorumu bildir</summary>{control("report", "Bildir", comment.id)}</details>}
            </div>)}
            {member && post.state === "published" && control("comment", "Yorum ekle")}
          </>}
        </article>;
      })}</div>
      <div className={styles.tools}>
        {page > 1 && <Link href={"?" + params + "&page=" + (page - 1)}>Önceki</Link>}
        {posts.length > 12 && <Link href={"?" + params + "&page=" + (page + 1)}>Sonraki</Link>}
      </div>
    </div>
  </Shell>;
}
