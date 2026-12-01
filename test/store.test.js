const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

test("store preserves valid guild data across save and reload", async () => {
  const originalCwd = process.cwd();
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "blueprint-store-"));
  try {
    process.chdir(temp);
    const storePath = require.resolve("../src/store");
    delete require.cache[storePath];
    const store = require("../src/store");
    store.load();
    store.guild("guild-1").config.staffRoleId = "role-1";
    await store.save();

    delete require.cache[storePath];
    const reloaded = require("../src/store");
    reloaded.load();
    assert.equal(reloaded.guild("guild-1").config.staffRoleId, "role-1");
  } finally {
    process.chdir(originalCwd);
    fs.rmSync(temp, { recursive: true, force: true });
  }
});

test("store does not overwrite a corrupt database with an empty one", () => {
  const originalCwd = process.cwd();
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "blueprint-corrupt-"));
  try {
    process.chdir(temp);
    fs.mkdirSync(path.join(temp, "data"));
    const original = "{not valid json";
    fs.writeFileSync(path.join(temp, "data", "db.json"), original);
    const storePath = require.resolve("../src/store");
    delete require.cache[storePath];
    const store = require("../src/store");
    assert.throws(() => store.load(), /Original file was preserved/);
    const files = fs.readdirSync(path.join(temp, "data"));
    const backup = files.find(name => name.startsWith("db.json.corrupt-"));
    assert.ok(backup, "corrupt database backup should exist");
    assert.equal(fs.readFileSync(path.join(temp, "data", backup), "utf8"), original);
    assert.equal(fs.readFileSync(path.join(temp, "data", "db.json"), "utf8"), original);
  } finally {
    process.chdir(originalCwd);
    fs.rmSync(temp, { recursive: true, force: true });
  }
});
