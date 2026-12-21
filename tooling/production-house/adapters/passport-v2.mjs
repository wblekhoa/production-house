import path from "node:path";

const ADAPTER_ID = "media-forge.video-passport";
const ADAPTER_VERSION = "1.0.0";
const INFERRED_VARIANT_FIELDS = [
  "dimensions",
  "distribution",
  "durationSeconds",
  "engine",
  "language",
  "ratio",
];
const STATUS_MAP = new Map([
  ["planning", "draft"],
  ["draft", "draft"],
  ["draft-review", "draft"],
  ["review", "candidate"],
  ["rendered", "candidate"],
  ["rendered-legacy", "candidate"],
  ["approved", "approved"],
  ["published", "approved"],
  ["archived", "archived"],
]);

const sortedUnique = (values) => [...new Set(values)].sort((left, right) => left.localeCompare(right));
const nullableString = (value) => (typeof value === "string" ? value : null);
const positiveNumber = (value) => (typeof value === "number" && value > 0 ? value : null);
const nonNegativeNumber = (value) =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;

function normalizedRatio(value) {
  if (typeof value !== "string") return null;
  const legacyRatios = new Map([
    ["9x16", "9:16"],
    ["1x1", "1:1"],
    ["16x9", "16:9"],
  ]);
  return legacyRatios.get(value) ?? value;
}

function normalizedDimensions(format) {
  if (format === null || typeof format !== "object" || Array.isArray(format)) return null;
  const width = positiveNumber(format.w) ?? positiveNumber(format.width);
  const height = positiveNumber(format.h) ?? positiveNumber(format.height);
  return width === null || height === null ? null : { width, height };
}

function normalizedStringSet(value) {
  return Array.isArray(value) && value.every((item) => typeof item === "string")
    ? sortedUnique(value)
    : null;
}

function normalizedRights(value) {
  const rights = value !== null && typeof value === "object" && !Array.isArray(value) ? value : {};
  return {
    source: nullableString(rights.source),
    usageConstraints: normalizedStringSet(rights.usageConstraints),
    redistributionBoundary: nullableString(rights.redistributionBoundary),
  };
}

function hasExplicitField(source, field) {
  if (field === "dimensions") return normalizedDimensions(source?.format) !== null;
  if (field === "ratio") return typeof source?.format?.ratio === "string";
  if (field === "distribution") return normalizedStringSet(source?.distribution) !== null;
  if (field === "durationSeconds") return nonNegativeNumber(source?.durationSeconds) !== null;
  return typeof source?.[field] === "string";
}

function sourceVariants(manifest) {
  if (
    manifest?.variants !== null &&
    typeof manifest?.variants === "object" &&
    !Array.isArray(manifest.variants) &&
    Object.keys(manifest.variants).length > 0
  ) {
    const variants = Object.keys(manifest.variants).map((variantKey) => ({
      variantKey,
      source: manifest.variants[variantKey],
      primary: false,
    }));
    if (
      typeof manifest.primaryVariant === "string" &&
      !Object.hasOwn(manifest.variants, manifest.primaryVariant)
    ) {
      variants.push({ variantKey: manifest.primaryVariant, source: manifest, primary: true });
    }
    return variants.sort(({ variantKey: left }, { variantKey: right }) => left.localeCompare(right));
  }
  return [{ variantKey: "primary", source: manifest, primary: true }];
}

export function passportAdapterMetadata(sourceFormat) {
  return {
    id: ADAPTER_ID,
    version: ADAPTER_VERSION,
    sourceFormat,
    authoritative: false,
  };
}

export function mapPassportStatus(status) {
  return STATUS_MAP.get(status) ?? "draft";
}

export function inferredVariantFields(manifest, classification) {
  if (classification === "invalid-json") return [];
  const inferred = new Set();
  for (const { source, primary } of sourceVariants(manifest)) {
    for (const field of INFERRED_VARIANT_FIELDS) {
      if (classification === "legacy" || primary || !hasExplicitField(source, field)) inferred.add(field);
    }
  }
  return sortedUnique(inferred);
}

function variantValue({ field, source, manifest, primary }) {
  if (field === "dimensions") {
    return normalizedDimensions(source?.format) ?? (primary ? null : normalizedDimensions(manifest?.format));
  }
  if (field === "ratio") {
    return normalizedRatio(source?.format?.ratio) ?? (primary ? null : normalizedRatio(manifest?.format?.ratio));
  }
  if (field === "distribution") {
    return normalizedStringSet(source?.distribution) ??
      (primary ? [] : (normalizedStringSet(manifest?.distribution) ?? []));
  }
  if (field === "durationSeconds") {
    return nonNegativeNumber(source?.durationSeconds) ??
      (primary ? null : nonNegativeNumber(manifest?.durationSeconds));
  }
  return nullableString(source?.[field]) ?? (primary ? null : nullableString(manifest?.[field]));
}

export function adaptManifestPassport(classifiedPassport) {
  const { classification, manifest, sourcePath, sourceSha256 } = classifiedPassport;
  const productionId = path.posix.dirname(sourcePath);
  const slug =
    typeof manifest?.slug === "string" && manifest.slug.length > 0
      ? manifest.slug
      : path.posix.basename(productionId);
  const revision = `source-sha256:${sourceSha256}`;
  const status = mapPassportStatus(manifest?.status);
  const owner = { scope: "project", canonicalSourcePath: sourcePath };
  const rights = normalizedRights(manifest?.rights);
  const common = {
    schemaVersion: 1,
    revision,
    status,
    owner,
    supersedes: null,
    createdAt: null,
    createdBy: `${ADAPTER_ID}@${ADAPTER_VERSION}`,
    rights,
    reuseScope: "production-only",
  };

  const variants = sourceVariants(manifest).map(({ variantKey, source, primary }) => {
    const inferredFields = sortedUnique(
      INFERRED_VARIANT_FIELDS.filter(
        (field) => classification === "legacy" || primary || !hasExplicitField(source, field),
      ),
    );
    return {
      ...common,
      recordType: "Variant",
      id: `${productionId}#${variantKey}`,
      productionId,
      language: variantValue({ field: "language", source, manifest, primary }),
      ratio: variantValue({ field: "ratio", source, manifest, primary }),
      dimensions: variantValue({ field: "dimensions", source, manifest, primary }),
      durationSeconds: variantValue({ field: "durationSeconds", source, manifest, primary }),
      engine: variantValue({ field: "engine", source, manifest, primary }),
      distribution: variantValue({ field: "distribution", source, manifest, primary }),
      extensions: { mediaForge: { inferredFields } },
    };
  });

  const production = {
    ...common,
    recordType: "Production",
    id: productionId,
    slug,
    title: typeof manifest?.title === "string" ? manifest.title : slug,
    objective: nullableString(manifest?.objective),
    variantIds: sortedUnique(variants.map(({ id }) => id)),
    extensions: {
      mediaForge: {
        passportPath: sourcePath,
        passportSha256: sourceSha256,
        passportClassification: classification,
        reviewSurfaces: [],
      },
    },
  };

  return {
    authoritative: false,
    production,
    variants,
    adapter: passportAdapterMetadata(classification),
  };
}

export function adaptPassportV2(classifiedPassport) {
  return adaptManifestPassport(classifiedPassport);
}
