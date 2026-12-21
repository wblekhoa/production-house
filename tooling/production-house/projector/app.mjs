function productionName(production) {
  return production.title || production.slug || production.productionId;
}

function visibleValue(value) {
  if (value === null) return "null";
  if (value === undefined) return "Not declared";
  if (value === "") return "\"\"";
  return String(value);
}

function exactFinding(finding) {
  return {
    code: finding.code,
    path: finding.path,
    pointer: finding.pointer,
    keyword: finding.keyword,
    message: finding.message,
    blocking: finding.blocking,
  };
}

export function buildProductionDetailModel(production) {
  return {
    name: productionName(production),
    ownerPath: production.ownerPath,
    passportPath: production.passportPath,
    passportSha256: production.passportSha256,
    classification: production.classification,
    limitations: Array.isArray(production.limitations) ? [...production.limitations] : [],
    findings: Array.isArray(production.findings)
      ? production.findings.map((finding) => exactFinding(finding))
      : [],
    reviewSurfaces: Array.isArray(production.reviewSurfaces)
      ? production.reviewSurfaces.map((surface) => ({
        role: surface.role,
        path: surface.path,
        pathSha256: surface.pathSha256,
        sourceVideoSha256: surface.sourceVideoSha256,
        adapterId: surface.adapter?.id,
        adapterVersion: surface.adapter?.version,
        limitations: Array.isArray(surface.limitations) ? [...surface.limitations] : [],
      }))
      : [],
  };
}

export async function catalogKeyForProductionId(
  productionId,
  cryptoProvider = globalThis.crypto,
) {
  if (typeof productionId !== "string" || productionId.length === 0) {
    throw new TypeError("productionId must be a non-empty string.");
  }
  if (typeof cryptoProvider?.subtle?.digest !== "function") {
    throw new TypeError("A Web Crypto SHA-256 provider is required.");
  }
  const bytes = new TextEncoder().encode(productionId);
  const digest = await cryptoProvider.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function searchableText(production) {
  return [
    production.title,
    production.slug,
    production.ownerPath,
    production.status,
    production.engine,
    production.classification,
  ]
    .filter((value) => typeof value === "string")
    .join(" ")
    .toLocaleLowerCase();
}

function makeElement(doc, tagName, { className, text } = {}) {
  const node = doc.createElement(tagName);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = String(text);
  return node;
}

function makeDefinitionList(doc, entries) {
  const list = makeElement(doc, "dl");
  for (const [term, description] of entries) {
    list.append(
      makeElement(doc, "dt", { text: term }),
      makeElement(doc, "dd", { text: visibleValue(description) }),
    );
  }
  return list;
}

function makeStringList(doc, values, emptyText) {
  if (values.length === 0) {
    return makeElement(doc, "p", { text: emptyText });
  }
  const list = makeElement(doc, "ul", { className: "evidence-list" });
  for (const value of values) {
    list.append(makeElement(doc, "li", { text: visibleValue(value) }));
  }
  return list;
}

function renderDetail(doc, detailBody, model) {
  const summary = makeElement(doc, "section", { className: "detail-group" });
  summary.append(
    makeElement(doc, "h3", { text: model.name }),
    makeElement(doc, "p", { className: "detail-owner", text: model.ownerPath }),
    makeDefinitionList(doc, [
      ["Passport path", model.passportPath],
      ["Passport SHA-256", model.passportSha256],
      ["Classification", model.classification],
    ]),
    makeElement(doc, "h3", { text: "Production limitations" }),
    makeStringList(doc, model.limitations, "No production limitations declared."),
  );

  const findings = makeElement(doc, "section", { className: "detail-group" });
  findings.append(makeElement(doc, "h3", {
    text: `Typed findings (${model.findings.length})`,
  }));
  if (model.findings.length === 0) {
    findings.append(makeElement(doc, "p", { text: "No typed findings." }));
  } else {
    for (const finding of model.findings) {
      const item = makeElement(doc, "article", { className: "finding" });
      item.append(
        makeElement(doc, "h4", { text: visibleValue(finding.code) }),
        makeDefinitionList(doc, [
          ["Path", finding.path],
          ["JSON pointer", finding.pointer],
          ["Keyword", finding.keyword],
          ["Message", finding.message],
          ["Blocking", finding.blocking],
        ]),
      );
      findings.append(item);
    }
  }

  const surfaces = makeElement(doc, "section", { className: "detail-group" });
  surfaces.append(makeElement(doc, "h3", {
    text: `Review-surface pointers (${model.reviewSurfaces.length})`,
  }));
  if (model.reviewSurfaces.length === 0) {
    surfaces.append(makeElement(doc, "p", {
      text: "No declared current or previous review-surface pointer.",
    }));
  } else {
    for (const surface of model.reviewSurfaces) {
      const pointer = makeElement(doc, "article", { className: "surface-pointer" });
      pointer.append(
        makeElement(doc, "h4", { text: `${visibleValue(surface.role)} pointer` }),
        makeDefinitionList(doc, [
          ["Path", surface.path],
          ["Pointer file SHA-256", surface.pathSha256],
          ["Source video SHA-256", surface.sourceVideoSha256],
          ["Adapter ID", surface.adapterId],
          ["Adapter version", surface.adapterVersion],
        ]),
        makeElement(doc, "h4", { text: "Surface limitations" }),
        makeStringList(doc, surface.limitations, "No surface limitations declared."),
      );
      surfaces.append(pointer);
    }
  }

  detailBody.replaceChildren(summary, findings, surfaces);
}

export async function initializeProductionHouse(doc, view = globalThis) {
  const summary = doc.querySelector("[data-catalog-summary]");
  const search = doc.querySelector("[data-production-search]");
  const list = doc.querySelector("[data-production-list]");
  const detail = doc.querySelector("[data-production-detail]");
  const detailBody = doc.querySelector("[data-production-detail-body]");
  if (!summary || !search || !list || !detail || !detailBody) {
    throw new Error("Production House projector skeleton is incomplete.");
  }
  if (typeof view.fetch !== "function") {
    throw new Error("Production House projector requires fetch.");
  }

  const response = await view.fetch("/__production-house/catalog", {
    headers: { accept: "application/json" },
  });
  if (!response.ok) throw new Error(`Catalog request failed with status ${response.status}.`);
  const catalog = await response.json();
  const productions = Array.isArray(catalog.productions) ? catalog.productions : [];
  let selectedProductionId = null;
  let detailRequest = 0;

  const showDetail = async (production, trigger) => {
    const requestNumber = detailRequest + 1;
    detailRequest = requestNumber;
    selectedProductionId = production.productionId;
    const key = await catalogKeyForProductionId(production.productionId, view.crypto);
    const detailResponse = await view.fetch(
      `/__production-house/production?id=${encodeURIComponent(key)}`,
      { headers: { accept: "application/json" } },
    );
    if (!detailResponse.ok) {
      throw new Error(`Production detail request failed with status ${detailResponse.status}.`);
    }
    const payload = await detailResponse.json();
    if (requestNumber !== detailRequest) return;
    renderDetail(doc, detailBody, buildProductionDetailModel(payload.production));
    for (const button of list.querySelectorAll("button")) {
      button.setAttribute("aria-pressed", button === trigger ? "true" : "false");
    }
    detail.focus({ preventScroll: true });
  };

  const renderList = () => {
    const query = search.value.trim().toLocaleLowerCase();
    const matches = productions.filter((production) => searchableText(production).includes(query));
    if (matches.length === 0) {
      list.replaceChildren(makeElement(doc, "p", {
        className: "empty",
        text: "No productions match this search.",
      }));
      return;
    }

    const fragment = doc.createDocumentFragment();
    for (const production of matches) {
      const card = makeElement(doc, "article", { className: "production-card" });
      const name = productionName(production);
      const button = makeElement(doc, "button", { text: "View detail" });
      button.type = "button";
      button.setAttribute("aria-label", `View detail: ${name}`);
      button.setAttribute(
        "aria-pressed",
        production.productionId === selectedProductionId ? "true" : "false",
      );
      button.addEventListener("click", () => {
        showDetail(production, button).catch((error) => {
          detailBody.replaceChildren(makeElement(doc, "p", {
            className: "error",
            text: error instanceof Error ? error.message : "Unable to load production detail.",
          }));
        });
      });
      card.append(
        makeElement(doc, "h3", { text: name }),
        makeElement(doc, "p", { className: "slug", text: production.slug }),
        makeDefinitionList(doc, [
          ["Owner", production.ownerPath],
          ["Status", production.status],
          ["Engine", production.engine],
          ["Classification", production.classification],
          ["Findings", Array.isArray(production.findings) ? production.findings.length : 0],
        ]),
        button,
      );
      fragment.append(card);
    }
    list.replaceChildren(fragment);
  };

  summary.textContent = `${productions.length} productions · non-authoritative read projection`;
  search.addEventListener("input", renderList);
  renderList();
}

if (typeof document !== "undefined") {
  initializeProductionHouse(document, globalThis).catch((error) => {
    const summary = document.querySelector("[data-catalog-summary]");
    const list = document.querySelector("[data-production-list]");
    if (summary) summary.textContent = "Catalog unavailable";
    if (list) {
      list.replaceChildren(makeElement(document, "p", {
        className: "error",
        text: error instanceof Error ? error.message : "Unable to load Production House.",
      }));
    }
  });
}
