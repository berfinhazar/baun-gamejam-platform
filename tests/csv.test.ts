import { expect, it } from "vitest";
import { csv } from "../src/modules/admissions/csv";

it("CSV alanlarını tırnaklar ve formül öneklerini etkisiz kılar", () => {
  for (const value of ["=A1", "+A1", "-42", "@A1", "  =A1", "\t+A1"]) {
    expect(csv(value)).toBe(`"'${value}"`);
  }
  expect(csv('A;"B"')).toBe('"A;""B"""');
});
