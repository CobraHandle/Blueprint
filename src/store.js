const fs = require("node:fs");
const path = require("node:path");

const dataDir = path.join(process.cwd(), "data");
const filePath = path.join(dataDir, "db.json");
let db = { guilds: {} };
let writeQueue = Promise.resolve();

function load() {
  fs.mkdirSync(dataDir, { recursive: true });
  if (!fs.existsSync(filePath)) {
    fs.writeFileSync(filePath, JSON.stringify(db, null, 2));
    return;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
    db = parsed && parsed.guilds ? parsed : { guilds: {} };
  } catch (error) {
    console.error("Could not read data/db.json. Starting with an empty database:", error.message);
    db = { guilds: {} };
  }
}

function guild(id) {
  if (!db.guilds[id]) {
    db.guilds[id] = {
      config: {},
      tickets: {},
      applications: {},
      giveaways: {},
      warnings: {}
    };
  }
  return db.guilds[id];
}

function save() {
  const snapshot = JSON.stringify(db, null, 2);
  writeQueue = writeQueue.then(async () => {
    fs.mkdirSync(dataDir, { recursive: true });
    const temp = filePath + ".tmp";
    await fs.promises.writeFile(temp, snapshot);
    await fs.promises.rename(temp, filePath);
  }).catch(error => console.error("Database save failed:", error));
  return writeQueue;
}

function allGuilds() { return db.guilds; }

module.exports = { load, guild, save, allGuilds };
