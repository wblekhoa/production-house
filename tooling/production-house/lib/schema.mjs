import crypto from "node:crypto";
import fs from "node:fs";
import Ajv2020 from "../../../vendor/ajv.cjs";

const validators = new Map();

export class SchemaCompileError extends Error {
  constructor(code, message, options) {
    super(message, options);
    this.name = "SchemaCompileError";
    this.code = code;
  }
}

export function compileSchema(schemaPath) {
  let realSchemaPath;
  try {
    realSchemaPath = fs.realpathSync(schemaPath);
  } catch (error) {
    throw new SchemaCompileError(
      "SCHEMA_NOT_FOUND",
      `Schema path is not a readable real file: ${schemaPath}`,
      { cause: error },
    );
  }

  let schemaBytes;
  try {
    schemaBytes = fs.readFileSync(realSchemaPath);
  } catch (error) {
    throw new SchemaCompileError(
      "SCHEMA_INVALID_JSON",
      `Schema is not valid JSON: ${realSchemaPath}`,
      { cause: error },
    );
  }

  const contentSha256 = crypto.createHash("sha256").update(schemaBytes).digest("hex");
  const cached = validators.get(realSchemaPath);
  if (cached?.contentSha256 === contentSha256) return cached.validate;

  let schema;
  try {
    schema = JSON.parse(schemaBytes.toString("utf8"));
  } catch (error) {
    throw new SchemaCompileError(
      "SCHEMA_INVALID_JSON",
      `Schema is not valid JSON: ${realSchemaPath}`,
      { cause: error },
    );
  }

  let validate;
  try {
    const ajv = new Ajv2020({ allErrors: true, strict: true });
    validate = ajv.compile(schema);
  } catch (error) {
    throw new SchemaCompileError(
      "SCHEMA_COMPILE_FAILED",
      `Schema could not be compiled as JSON Schema 2020-12: ${realSchemaPath}`,
      { cause: error },
    );
  }

  validators.set(realSchemaPath, { contentSha256, validate });
  return validate;
}
