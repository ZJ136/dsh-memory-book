import test from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

test("client dictionary covers both locales with matching keys and placeholders", async (t) => {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const file = path.join(here, "..", "client.js");
  const code = await fs.readFile(file, "utf8");
  let definition = null;
  globalThis.window = { __ModuleLoader__: { load(value) { definition = value; } } };
  t.after(() => { delete globalThis.window; });
  await import(pathToFileURL(file).href + "?test=" + Date.now());
  assert.ok(definition && typeof definition.factory === "function");
  let dict = null;
  const React = {
    createElement() { return {}; },
    Fragment: "Fragment",
    useState() { return [null, () => {}]; },
    useEffect() {},
    useRef() { return { current: null }; },
    useId() { return ":r0:"; },
  };
  const ReactDOM = { createPortal() { return null; } };
  const required = (id) => {
    if (id === "react") return React;
    if (id === "react-dom") return ReactDOM;
    throw new Error("unexpected client dependency: " + id);
  };
  const plugin = definition.factory(required);
  const ctx = {
    effect(fn) { return fn(); },
    locale: { register(_namespace, value) { dict = value; } },
    slots: { inject(_name, fn) { return fn(); }, register() { return {}; } },
  };
  plugin.apply(ctx);
  assert.ok(dict && dict.zh && dict.en);
  const zh = Object.keys(dict.zh).sort();
  const en = Object.keys(dict.en).sort();
  assert.deepEqual(zh, en);
  assert.ok(zh.length > 70, "client dictionary should stay comprehensive");
  for (const key of zh) {
    assert.ok(typeof dict.zh[key] === "string" && dict.zh[key].length > 0, key);
    assert.ok(typeof dict.en[key] === "string" && dict.en[key].length > 0, key);
    const before = [...dict.zh[key].matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    const after = [...dict.en[key].matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
    assert.deepEqual(before, after, "placeholder mismatch for " + key);
  }
  assert.equal(dict.zh["memory.scope.title"], "记忆范围");
  assert.ok(dict.zh["memory.excludedSessions"]);
  // Hidden companion side threads must not reappear as recent sessions or session-search hits.
  assert.match(code, /const isHiddenSession = \(id\) =>/);
  assert.match(code, /row\.origin === "subagent" \|\| row\.origin === "side"/);
  assert.match(code, /row\.origin !== "subagent" && row\.origin !== "side"/);
  assert.match(code, /!isHiddenSession\(item\.sessionId\)/);
});
