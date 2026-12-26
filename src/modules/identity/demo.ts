export const demoRoles = {
  participant: "Katılımcı",
  applicant: "Başvuru sahibi",
  instructor: "Eğitmen",
  assistant: "Asistan",
  juror: "Jüri",
  organizer: "Organizatör",
  administrator: "Sistem yöneticisi",
};

export function demoEnabled() {
  const { APP_ENV, DEMO_ACCESS, DEMO_PASSWORD, DATABASE_URL } = process.env;
  if (APP_ENV !== "test" || DEMO_ACCESS !== "true" || !DEMO_PASSWORD || !DATABASE_URL) return false;
  return URL.canParse(DATABASE_URL) && new URL(DATABASE_URL).pathname === "/gamejam_demo";
}
