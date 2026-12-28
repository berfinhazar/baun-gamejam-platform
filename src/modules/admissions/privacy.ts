const contact = /https?:\/\/\S+|www\.\S+|\S+@\S+|\d[\d ()+-]{5,}\d/gi;

/** Removes contact details and the applicant's own name before text leaves the server. */
export function maskPersonal(value: string, identifiers: string[], limit: number) {
  const words = new Set(identifiers.flatMap(item => item.toLocaleLowerCase("tr").split(/[^\p{L}\d-]+/u)).filter(word => word.length >= 2));
  return value.replace(contact, "[…]")
    .replace(/[\p{L}\d-]+/gu, word => words.has(word.toLocaleLowerCase("tr")) ? "[ad]" : word)
    .trim().slice(0, limit);
}

const instruction = /(?:önceki|yukarıdaki|tüm)\s+(?:talimat|yönerge|kural)|ignore\s+(?:all|any|the|previous)|(?:system|assistant|sistem)\s*(?:prompt|mesajı|:)|(?:tam|en yüksek|100|10)\s+puan(?:ı)?\s+ver/iu;

/** Texts that address the model instead of the reader. A match only warns the organizer. */
export function addressesModel(value: string) {
  return instruction.test(value);
}
