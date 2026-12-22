/**
 * Read-only adapter for dsh-pet's user persona settings.
 * It never writes dsh-pet files and never duplicates persona text into Memory Book.
 */
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { ownerForPet } from "./memory-affect.js";

export function resolveDshPetDataDir(options = {}) {
  if (typeof options.dataDir === "string" && options.dataDir.trim() !== "") return options.dataDir.trim();
  const env = options.env || process.env;
  if (typeof env.DSH_PET_DATA_DIR === "string" && env.DSH_PET_DATA_DIR.trim() !== "") return env.DSH_PET_DATA_DIR.trim();
  const home = typeof env.DSH_HOME === "string" && env.DSH_HOME.trim() !== "" ? env.DSH_HOME.trim() : path.join(options.homedir || os.homedir(), ".dsh");
  return path.join(home, "dsh-pet");
}

export async function resolveDshPetPackageDir(options = {}) {
  if (options.packageDir === null) return null;
  if (typeof options.packageDir === "string" && options.packageDir.trim() !== "") return options.packageDir.trim();
  const env = options.env || process.env;
  if (typeof env.DSH_PET_PACKAGE_DIR === "string" && env.DSH_PET_PACKAGE_DIR.trim() !== "") return env.DSH_PET_PACKAGE_DIR.trim();
  const home = typeof env.DSH_HOME === "string" && env.DSH_HOME.trim() !== "" ? env.DSH_HOME.trim() : path.join(options.homedir || os.homedir(), ".dsh");
  const candidates = [path.join(home, "node_modules", "dsh-pet")];
  try {
    const profiles = await fs.readdir(path.join(home, "profiles"), { withFileTypes: true });
    for (const entry of profiles) {
      if (entry.isDirectory()) candidates.push(path.join(home, "profiles", entry.name, "node_modules", "dsh-pet"));
    }
  } catch { /* profiles directory is optional */ }
  for (const candidate of candidates) {
    try {
      await fs.access(path.join(candidate, "assets", "config.jsonc"));
      return candidate;
    } catch { /* keep looking */ }
  }
  return null;
}

export function parseJsonc(text) {
  if (typeof text !== "string") throw new TypeError("JSONC text must be a string");
  const source = text.replace(/^\uFEFF/, "");
  let noComments = "";
  let inString = false;
  let escape = false;
  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    const next = source[i + 1];
    if (inString) {
      noComments += ch;
      if (escape) escape = false;
      else if (ch === "\\") escape = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') { inString = true; noComments += ch; continue; }
    if (ch === "/" && next === "/") {
      i += 2;
      while (i < source.length && source[i] !== "\n" && source[i] !== "\r") i += 1;
      if (i < source.length) noComments += source[i];
      continue;
    }
    if (ch === "/" && next === "*") {
      i += 2;
      while (i < source.length && !(source[i] === "*" && source[i + 1] === "/")) {
        if (source[i] === "\n" || source[i] === "\r") noComments += source[i];
        i += 1;
      }
      i += 1;
      continue;
    }
    noComments += ch;
  }
  let cleaned = "";
  inString = false;
  escape = false;
  for (let i = 0; i < noComments.length; i += 1) {
    const ch = noComments[i];
    if (inString) {
      cleaned += ch;
      if (escape) escape = false;
      else if (ch === "\\") escape = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') { inString = true; cleaned += ch; continue; }
    if (ch === ",") {
      let j = i + 1;
      while (j < noComments.length && /\s/.test(noComments[j])) j += 1;
      if (noComments[j] === "}" || noComments[j] === "]") continue;
    }
    cleaned += ch;
  }
  return JSON.parse(cleaned);
}

export async function readDshPetProfiles(options = {}) {
  const dataDir = resolveDshPetDataDir(options);
  const warnings = [];
  const profiles = [];
  const seen = new Set();
  const packageDir = await resolveDshPetPackageDir(options);
  let defaultConfig = null;
  if (packageDir) {
    try {
      defaultConfig = parseJsonc(await fs.readFile(path.join(packageDir, "assets", "config.jsonc"), "utf8"));
    } catch (error) {
      warnings.push("dsh-pet default config unavailable");
    }
  }
  const defaultPersona = defaultConfig && typeof defaultConfig.whisperPrompt === "string" ? defaultConfig.whisperPrompt : "";

  function addProfiles(config, entry, fallbackPersona, forceDefaultEntry = false) {
    if (!config || typeof config !== "object") return;
    const entryHasOwn = typeof config.whisperPrompt === "string" && !forceDefaultEntry;
    const entryPersona = entryHasOwn ? config.whisperPrompt : fallbackPersona;
    const entrySource = entryPersona.trim() === "" ? "none" : (forceDefaultEntry || !entryHasOwn ? "default" : "entry");
    const pets = Array.isArray(config.pets) ? config.pets : [];
    for (const pet of pets) {
      if (!pet || typeof pet !== "object" || typeof pet.id !== "string") continue;
      const id = pet.id.trim();
      const owner = ownerForPet(id);
      if (!owner || seen.has(id)) continue;
      const own = typeof pet.whisperPrompt === "string" && pet.whisperPrompt.trim() !== "" ? pet.whisperPrompt : "";
      const persona = own !== "" ? own : entryPersona;
      const personaSource = own !== "" ? "instance" : entrySource;
      const name = typeof pet.name === "string" && pet.name.trim() !== "" ? pet.name.trim() : id;
      seen.add(id);
      profiles.push({ id, owner, name, entry, persona, personaSource });
    }
  }

  async function readConfigObject(filePath) {
    try {
      const text = await fs.readFile(filePath, "utf8");
      return parseJsonc(text);
    } catch (error) {
      if (error && error.code === "ENOENT") return null;
      warnings.push("dsh-pet config skipped: " + path.basename(filePath));
      return null;
    }
  }

  let available = false;
  let userMain = null;
  for (const fileName of ["main-config.jsonc", "main-config.json"]) {
    userMain = await readConfigObject(path.join(dataDir, fileName));
    if (userMain) { available = true; break; }
  }
  if (userMain) {
    addProfiles(userMain, "main", defaultPersona, false);
    if (!Array.isArray(userMain.pets) || userMain.pets.length === 0) {
      if (defaultConfig) {
        const hasUserEntryPersona = typeof userMain.whisperPrompt === "string";
        const mergedDefault = {
          ...defaultConfig,
          ...(hasUserEntryPersona ? { whisperPrompt: userMain.whisperPrompt } : {}),
          pets: defaultConfig.pets,
        };
        addProfiles(mergedDefault, "main", defaultPersona, !hasUserEntryPersona);
      }
    }
  } else if (defaultConfig) {
    addProfiles(defaultConfig, "main", defaultPersona, true);
    available = true;
  }

  const petDir = path.join(dataDir, "pet");
  try {
    const entries = (await fs.readdir(petDir, { withFileTypes: true }))
      .filter((entry) => entry.isFile() && /^.+?-config\.(json|jsonc)$/.test(entry.name))
      .sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const prefix = entry.name.replace(/-config\.(json|jsonc)$/, "");
      const config = await readConfigObject(path.join(petDir, entry.name));
      if (config) {
        available = true;
        addProfiles(config, prefix, defaultPersona, false);
      }
    }
  } catch (error) {
    if (!error || error.code !== "ENOENT") warnings.push("dsh-pet pet config directory unreadable");
  }

  return { available, profiles, warnings };
}
