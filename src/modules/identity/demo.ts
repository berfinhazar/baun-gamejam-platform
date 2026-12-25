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
  return process.env.APP_ENV === "test" && process.env.DEMO_ACCESS === "true"
    && Boolean(process.env.DEMO_PASSWORD);
}
