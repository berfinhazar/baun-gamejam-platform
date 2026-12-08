import { writeFileSync } from "node:fs";
import { getTableConfig } from "drizzle-orm/pg-core";
import * as schema from "../src/db/schema";

const tables = Object.values(schema)
  .map(getTableConfig)
  .sort((left, right) => left.name.localeCompare(right.name));

const lines = ["# Faz 1A · Veritabanı ER diyagramı", "", `${tables.length} uygulama tablosu. Kaynak şemadan npm run db:diagram ile üretilir.`, "", "```mermaid", "erDiagram"];

for (const table of tables) {
  lines.push(`    ${table.name} {`);
  const foreignColumns = new Set(table.foreignKeys.flatMap((key) => key.reference().columns.map((column) => column.name)));
  for (const column of table.columns) {
    const marks = [
      column.primary ? "PK" : "",
      foreignColumns.has(column.name) ? "FK" : "",
      column.isUnique ? "UK" : "",
    ].filter(Boolean);
    const type = column.getSQLType().split(/[ (]/)[0];
    lines.push(`        ${type} ${column.name}${marks.length ? " " + marks.join(",") : ""}`);
  }
  lines.push("    }");
}

for (const table of tables) {
  for (const key of table.foreignKeys) {
    const { columns, foreignColumns, foreignTable } = key.reference();
    const optional = columns.some((column) => !column.notNull);
    const unique = table.uniqueConstraints.some((constraint) =>
      constraint.columns.length === columns.length &&
      constraint.columns.every((column) => columns.includes(column)),
    );
    lines.push(`    ${getTableConfig(foreignTable).name} ${optional ? "|o" : "||"}--${unique ? "o|" : "o{"} ${table.name} : "${columns.map((column) => column.name).join(",")} -> ${foreignColumns.map((column) => column.name).join(",")}"`);
  }
}

writeFileSync("docs/ER.md", [...lines, "```", ""].join("\n"));
