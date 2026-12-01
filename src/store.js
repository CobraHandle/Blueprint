const fs = require("node:fs");
const path = require("node:path");

const dataDir = path.join(process.cwd(), "data");
const filePath = path.join(dataDir, "db.json");
let db = { guilds: {} };
let writeQueue = Promise.resolve();

function load() {
  fs.mkdirSync(dataDir, { recursive: true });
  if (!fs.existsSync(filePath)) {
    fs.writeFileSync(filePath, JSON.stringify(db, null, 2), { flag: "wx" });
    return;
  }

  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (error) {
    const backupPath = `${filePath}.corrupt-${Date.now()}`;
    try {
      fs.renameSync(filePath, backupPath);
    } catch (backupError) {
      throw new Error(`Database is corrupt and could not be preserved: ${backupError.message}`, { cause: error });
    }
    throw new Error(`Database JSON was invalid. Original file was preserved as ${backupPath}; restore or repair it before restarting.`, { cause: error });
  }

  if (!parsed || typeof parsed !== "object" || !parsed.guilds || typeof parsed.guilds !== "object" || Array.isArray(parsed.guilds)) {
    throw new Error("Database format is invalid. The original file was left untouched; repair it before restarting.");
  }
  db = parsed;
}

function guild(id) {
  if (!db.guilds[id]) {
    db.guilds[id] = { config: {}, tickets: {}, applications: {}, giveaways: {}, warnings: {} };
  }
  const data = db.guilds[id];
  data.config ||= {};
  data.tickets ||= {};
  data.applications ||= {};
  data.giveaways ||= {};
  data.warnings ||= {};
  return data;
}

function save() {
  const snapshot = JSON.stringify(db, null, 2);
  const operation = writeQueue.then(async () => {
    fs.mkdirSync(dataDir, { recursive: true });
    const temp = `${filePath}.tmp`;
    await fs.promises.writeFile(temp, snapshot, { encoding: "utf8", mode: 0o600 });
    await fs.promises.rename(temp, filePath);
  });
  writeQueue = operation.catch(() => {});
  return operation;
}

function allGuilds() { return db.guilds; }

module.exports = { load, guild, save, allGuilds };
