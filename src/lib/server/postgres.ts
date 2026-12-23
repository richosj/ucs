import "server-only";
import { Client, type ClientConfig, Pool } from "pg";
import type { Project } from "@/lib/project";

const db = globalThis as typeof globalThis & { ucsReadPool?: Pool };

class ProjectClient extends Client {
  constructor(config?: ClientConfig) {
    super(config);
    if (!this.ssl) {
      // Refuse to send the secret if a non-TLS server requests a raw password.
      this.connection.once("authenticationCleartextPassword", () => { this.password = ""; });
    }
  }
}

function readPool() {
  if (db.ucsReadPool) return db.ucsReadPool;
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("PostgreSQL 연결 정보가 없습니다.");
  const pool = new Pool({
    Client: ProjectClient,
    connectionString,
    options: "-c default_transaction_read_only=on",
    application_name: "ucs-next-read",
    connectionTimeoutMillis: 5000,
    statement_timeout: 10000,
    max: 4,
  });
  pool.on("error", () => console.error("PostgreSQL 유휴 연결이 끊어졌습니다."));
  db.ucsReadPool = pool;
  return pool;
}

const projectColumns = `SELECT id, year AS y, name AS nm, client AS cl, type AS ty,
                              period AS dt, description AS dc, subtitle AS sn,
                              site_url AS url, view_url AS vurl,
                              thumbnail AS img, background AS bg,
                              main_image AS main, sub_image AS sub,
                              type_image AS tp, type_image_mobile AS tpm
                         FROM ucs.project`;

export async function readProjects(id?: string): Promise<Project[]> {
  const result = await readPool().query<Project>(
    id === undefined
      ? projectColumns + " ORDER BY year DESC, period DESC, id DESC"
      : projectColumns + " WHERE id = $1",
    id === undefined ? [] : [id],
  );
  return result.rows;
}

export async function findMember(username: string) {
  const result = await readPool().query<{ password_hash: string; active: boolean }>(
    `SELECT password_hash, active FROM ucs.member WHERE username = $1`,
    [username],
  );
  const row = result.rows[0];
  return row ? { passwordHash: row.password_hash, active: row.active } : null;
}
