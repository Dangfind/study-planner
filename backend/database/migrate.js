import { readFile, readdir } from "node:fs/promises";

import { fileURLToPath } from "node:url";
import path from "node:path";
import pg from "pg";

const here = path.dirname(fileURLToPath(import.meta.url));
try {
    process.loadEnvFile(path.join(here, "..", ".env")); // Node 20.12+
} catch {
    // không có .env hoặc Node cũ: dùng biến môi trường có sẵn
}

if (!process.env.DATABASE_URL) {
    console.error("Thiếu DATABASE_URL (đặt trong backend/.env hoặc biến môi trường).");
    process.exit(1);
}

const dir = path.join(here, "migrations");
const cmd = process.argv[2] ?? "up";
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });

async function main() {
    await client.connect();
    await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name       text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )`);

    const files = (await readdir(dir))
        .filter((f) => f.endsWith(".sql") && !f.endsWith(".down.sql"))
        .sort();
    const applied = new Set(
        (await client.query("SELECT name FROM schema_migrations")).rows.map((r) => r.name),
    );

    if (cmd === "up") {
        const pending = files.filter((f) => !applied.has(f));
        if (!pending.length) return console.log("Không có migration mới.");
        for (const f of pending) {
            await client.query(await readFile(path.join(dir, f), "utf8"));
            await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [f]);
            console.log("✔ up   ", f);
        }
    } else if (cmd === "down") {
        const { rows } = await client.query(
            "SELECT name FROM schema_migrations ORDER BY name DESC LIMIT 1",
        );
        if (!rows.length) return console.log("Chưa có migration nào để hoàn tác.");
        const f = rows[0].name;
        const down = f.replace(/\.sql$/, ".down.sql");
        await client.query(await readFile(path.join(dir, down), "utf8"));
        await client.query("DELETE FROM schema_migrations WHERE name = $1", [f]);
        console.log("✔ down ", f);
    } else if (cmd === "status") {
        for (const f of files) console.log(applied.has(f) ? "[x]" : "[ ]", f);
    } else {
        console.error(`Lệnh không hợp lệ: ${cmd}. Dùng: up | down | status`);
        process.exitCode = 1;
    }
}

main()
    .catch((e) => {
        console.error("Lỗi migration:", e.message);
        process.exitCode = 1;
    })
    .finally(() => client.end());