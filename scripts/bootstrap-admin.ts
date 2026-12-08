import "dotenv/config";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { z } from "zod";
import { accounts, systemRoles, users } from "../src/db/schema";
import { hashPassword } from "../src/modules/identity/password";

const config = z.object({
  DATABASE_URL: z.string().min(1),
  ADMIN_EMAIL: z.string().trim().toLowerCase().email(),
  ADMIN_NAME: z.string().trim().min(1).max(100),
  ADMIN_PASSWORD: z.string().min(12).max(128),
}).safeParse(process.env);
if (!config.success) throw new Error("DATABASE_URL, ADMIN_EMAIL, ADMIN_NAME ve 12–128 karakterlik ADMIN_PASSWORD gerekli.");

const { DATABASE_URL, ADMIN_EMAIL, ADMIN_NAME, ADMIN_PASSWORD } = config.data;
const pool = new Pool({ connectionString: DATABASE_URL, max: 1 });

try {
  const password = await hashPassword(ADMIN_PASSWORD);
  await drizzle(pool).transaction(async (tx) => {
    const [user] = await tx.insert(users).values({
      email: ADMIN_EMAIL, name: ADMIN_NAME, emailVerified: true,
    }).onConflictDoNothing().returning({ id: users.id });
    if (!user) throw new Error("Bu e-posta zaten kayıtlı.");
    await tx.insert(accounts).values({ userId: user.id, accountId: user.id, providerId: "credential", password });
    await tx.insert(systemRoles).values({ userId: user.id, role: "administrator" });
  });
  console.log("Sistem yöneticisi oluşturuldu.");
} finally {
  await pool.end();
}
