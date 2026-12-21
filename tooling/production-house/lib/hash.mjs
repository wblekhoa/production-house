import crypto from "node:crypto";
import fs from "node:fs";
import { canonicalJson } from "../../video/orchestration/lib/canonical.mjs";

export const sha256HexBytes = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");
export const sha256FileHex = (filePath) => sha256HexBytes(fs.readFileSync(filePath));
export const hashCanonicalHex = (value) => sha256HexBytes(Buffer.from(canonicalJson(value), "utf8"));
