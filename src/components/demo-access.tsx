import { demoEnabled, demoRoles } from "../modules/identity/demo";
import "./demo-access.css";

export function DemoAccess() {
  if (!demoEnabled()) return null;
  return <details className="demo-access">
    <summary>Demo hesaplarıyla keşfet</summary>
    <p>Örnek verilerle çalışır. Denemek istediğin rolü seç.</p>
    <form action="/api/auth/demo" method="post">
      {Object.entries(demoRoles).map(([role, label]) =>
        <button key={role} name="role" value={role} type="submit">{label}</button>)}
    </form>
  </details>;
}
