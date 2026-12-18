import {
  REV5_ASTRA_PACKAGE_IDS,
  REV5_CONTROL_PACKAGE_IDS,
  REV5_DEFAULT_PACKAGE_ID,
} from "./rev5-levels.js";

export const PUBLIC_ASTRA_CATALOG_META = "r4d-astra-public-catalog";

export function resolveAstraCatalogDelivery({ search = "", publicCatalogUrl = "" } = {}) {
  const privateRequested = new URLSearchParams(search).get("privateAstraOverlay") === "1";
  if (privateRequested) {
    return Object.freeze({ mode: "private", catalogUrl: "./__private-astra__/catalog.json" });
  }
  if (!publicCatalogUrl) return Object.freeze({ mode: "control", catalogUrl: null });
  assertLocalUrl(publicCatalogUrl, "public Astra catalog URL");
  return Object.freeze({ mode: "public", catalogUrl: publicCatalogUrl });
}

export function mergeAstraCatalogs(controlCatalog, astraCatalog) {
  assertCatalogIds(controlCatalog, REV5_CONTROL_PACKAGE_IDS, "control catalog");
  assertCatalogIds(astraCatalog, REV5_ASTRA_PACKAGE_IDS, "Astra catalog");
  if (astraCatalog.packages[0].id !== REV5_DEFAULT_PACKAGE_ID) {
    throw new Error("public Astra catalog must put Shchedryk first");
  }
  return Object.freeze({
    catalogVersion: controlCatalog.catalogVersion,
    packages: Object.freeze([...astraCatalog.packages, ...controlCatalog.packages]),
  });
}

export function isAstraCatalogEntry(entry) {
  return REV5_ASTRA_PACKAGE_IDS.includes(entry?.id);
}

export function isAstraRuntimeMode(mode) {
  return typeof mode === "string" && mode.startsWith("astra-");
}

export function isFullAstraRuntimeMode(mode) {
  return isAstraRuntimeMode(mode) && mode.endsWith("-full");
}

function assertCatalogIds(catalog, expectedIds, label) {
  if (!catalog || !Array.isArray(catalog.packages)) throw new Error(`${label} is invalid`);
  const actual = catalog.packages.map((entry) => entry.id);
  if (JSON.stringify(actual) !== JSON.stringify(expectedIds)) {
    throw new Error(`${label} must contain the exact ordered rev5 package identities`);
  }
}

function assertLocalUrl(value, label) {
  if (typeof value !== "string" || !value.trim()) throw new Error(`${label} must be non-empty`);
  if (value.includes("\\") || value.startsWith("/") || value.startsWith("//")) {
    throw new Error(`${label} must stay relative to the public payload`);
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(value) || value.split("/").includes("..")) {
    throw new Error(`${label} must not contain a scheme or escape the public payload`);
  }
}
