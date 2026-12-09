import { z } from "zod";

export const criteriaConfig = z.array(z.object({
  label: z.string().trim().min(2).max(100),
  weight: z.number().int().min(1).max(100),
  min: z.number().int().min(0).max(1000),
  max: z.number().int().min(1).max(1000),
}).refine(({ min, max }) => max > min)).min(1).max(12).refine((rows) =>
  rows.reduce((total, row) => total + row.weight, 0) === 100
  && new Set(rows.map(({ label }) => label.toLocaleLowerCase("tr"))).size === rows.length);
