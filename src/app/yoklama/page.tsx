import { headers } from "next/headers";
import Link from "next/link";
import { z } from "zod";
import { ActionForm } from "../../components/action-form";
import { Shell } from "../../components/shell";
import { getActor } from "../../modules/identity/access";
import { attendanceAction } from "../../modules/operations/actions";

export default async function AttendancePage({ searchParams }: { searchParams: Promise<{ window?: string; signature?: string }> }) {
  const actor = await getActor(await headers());
  const input = z.object({ window: z.uuid(), signature: z.string().regex(/^[a-f0-9]{64}$/) }).safeParse(await searchParams);
  return <Shell signedIn={Boolean(actor)}><section className="card narrow">
    <h1 className="page-title">Eğitim yoklaması</h1>
    {!input.success ? <p>Bağlantı geçersiz.</p> : !actor ? <p><Link className="underline" href="/giris">Giriş yap</Link> ve QR kodu yeniden aç.</p>
      : <ActionForm action={attendanceAction} label="Yoklamayı kaydet">
        <input type="hidden" name="windowId" value={input.data.window} /><input type="hidden" name="signature" value={input.data.signature} />
      </ActionForm>}
  </section></Shell>;
}
