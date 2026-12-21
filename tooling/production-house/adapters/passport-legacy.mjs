import { adaptManifestPassport } from "./passport-v2.mjs";

export function adaptPassportLegacy(classifiedPassport) {
  return adaptManifestPassport(classifiedPassport);
}
