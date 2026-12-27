const express = require('express');
const { Pool } = require('pg');
const app = express();
const pool = new Pool({
  host: process.env.SQL_HOST,
  user: process.env.SQL_USER,
  password: process.env.SQL_PASSWORD,
  database: process.env.SQL_DB_NAME,
});
app.get('/testdb', async (req, res) => {
  try {
    const result = await pool.query('SELECT 1 as val');
    res.json({ ok: true, val: result.rows[0].val });
  } catch (err) {
    res.status(500).json({ error: err.message, cause: err.cause });
  }
});
app.listen(3001, () => console.log('Listening on 3001'));
