import { courseAlias } from "../delivery/secrets";

export const courseId = "c0de0000-0000-4000-8000-000000000100";

export const demoRoles = {
  participant: "Katılımcı",
  applicant: "Başvuru sahibi",
  instructor: "Eğitmen",
  assistant: "Asistan",
  juror: "Jüri",
  organizer: "Organizatör",
  administrator: "Sistem yöneticisi",
};

// Accounts that can read applications or change records always need the password.
const { organizer: _organizer, administrator: _administrator, ...openRoles } = demoRoles;
export const quickRoles = openRoles;

export const teacherLogin = "hoca";
const teacherEmail = "organizer@gamejam.example.test";

/**
 * The sample account printed under the instructor's sign-in form. Everyone can use it, so its
 * password is separate from DEMO_PASSWORD, which opens the administrator account.
 */
export function teacherAccount() {
  const { TEACHER_PASSWORD, DEMO_PASSWORD, SHOW_TEACHER_ACCOUNT } = process.env;
  if (!demoEnabled() || SHOW_TEACHER_ACCOUNT === "false") return null;
  if (!TEACHER_PASSWORD || TEACHER_PASSWORD === DEMO_PASSWORD) return null;
  return { login: teacherLogin, password: TEACHER_PASSWORD, email: teacherEmail };
}

/** Resolves what a person types on the sign-in form to the stored demo account. */
export function demoLogin(value: string) {
  const login = value.trim().toLowerCase();
  if (login === teacherLogin) return teacherEmail;
  // Applicants sign in with their own address. Their account only knows the alias.
  return login.includes("@") && !login.endsWith(".example.test") ? courseAlias(courseId, login) : login;
}

export function demoEnabled() {
  const { APP_ENV, DEMO_ACCESS, DEMO_PASSWORD, DATABASE_URL } = process.env;
  if (APP_ENV !== "test" || DEMO_ACCESS !== "true" || !DEMO_PASSWORD || !DATABASE_URL) return false;
  return URL.canParse(DATABASE_URL) && new URL(DATABASE_URL).pathname === "/gamejam_demo";
}
