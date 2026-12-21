const { pool } = require("./src/config/db");

async function inspect() {
  try {
    console.log("=== GOD'S TALES Database Inspector ===");
    const tablesRes = await pool.query(`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
      ORDER BY table_name;
    `);

    const tables = tablesRes.rows.map(r => r.table_name);
    console.log(`Found ${tables.length} tables in database:\n`);

    for (const t of tables) {
      try {
        const countRes = await pool.query(`SELECT COUNT(*) AS cnt FROM "${t}"`);
        console.log(`- ${t}: ${countRes.rows[0].cnt} rows`);
      } catch (e) {
        console.log(`- ${t}: (error querying count)`);
      }
    }
    process.exit(0);
  } catch (err) {
    console.error("Inspection failed:", err);
    process.exit(1);
  }
}

inspect();
