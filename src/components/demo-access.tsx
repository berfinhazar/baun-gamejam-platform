import { demoEnabled, quickRoles } from "../modules/identity/demo";
import "./demo-access.css";

export function DemoAccess() {
  if (!demoEnabled()) return null;
  return <details className="demo-access">
    <summary>Örnek hesapla dene</summary>
    <p>Parola gerekmez. Bir rol seç, paneli o kişinin gözünden gör. Hesaplar ortaktır, kişisel bilgi yazma.</p>
    <form action="/api/auth/demo" method="post">
      {Object.entries(quickRoles).map(([role, label]) =>
        <button key={role} name="role" value={role} type="submit">{label}</button>)}
    </form>
  </details>;
}
