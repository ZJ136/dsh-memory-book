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

  function addProfiles(config, entry) {
    if (!config || typeof config !== "object") return;
    const entryPersona = typeof config.whisperPrompt === "string" ? config.whisperPrompt : "";
    const pets = Array.isArray(config.pets) ? config.pets : [];
    for (const pet of pets) {
      if (!pet || typeof pet !== "object" || typeof pet.id !== "string") continue;
      const id = pet.id.trim();
      const owner = ownerForPet(id);
      if (!owner || seen.has(id)) continue;
      const own = typeof pet.whisperPrompt === "string" && pet.whisperPrompt.trim() !== "" ? pet.whisperPrompt : "";
      const persona = own !== "" ? own : entryPersona;
      const personaSource = own !== "" ? "instance" : (entryPersona.trim() !== "" ? "entry" : "none");
      const name = typeof pet.name === "string" && pet.name.trim() !== "" ? pet.name.trim() : id;
      seen.add(id);
      profiles.push({ id, owner, name, entry, persona, personaSource });
    }
  }

  async function readConfigFile(filePath, entry) {
    try {
      const text = await fs.readFile(filePath, "utf8");
      const config = parseJsonc(text);
      addProfiles(config, entry);
      return true;
    } catch (error) {
      if (error && error.code === "ENOENT") return false;
      warnings.push("dsh-pet config skipped: " + path.basename(filePath));
      return false;
    }
  }

  let available = false;
  for (const fileName of ["main-config.jsonc", "main-config.json"]) {
    if (await readConfigFile(path.join(dataDir, fileName), "main")) { available = true; break; }
  }

  const petDir = path.join(dataDir, "pet");
  try {
    const entries = (await fs.readdir(petDir, { withFileTypes: true }))
      .filter((entry) => entry.isFile() && /^.+?-config\.(json|jsonc)$/.test(entry.name))
      .sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const prefix = entry.name.replace(/-config\.(json|jsonc)$/, "");
      if (await readConfigFile(path.join(petDir, entry.name), prefix)) available = true;
    }
  } catch (error) {
    if (!error || error.code !== "ENOENT") warnings.push("dsh-pet pet config directory unreadable");
  }

  return { available, profiles, warnings };
}
