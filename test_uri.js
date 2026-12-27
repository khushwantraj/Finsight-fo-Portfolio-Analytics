const { Pool } = require('pg');
const uri = `postgresql://${process.env.SQL_USER}:${encodeURIComponent(process.env.SQL_PASSWORD)}@localhost/${process.env.SQL_DB_NAME}?host=${process.env.SQL_HOST}`;
const pool = new Pool({ connectionString: uri });
pool.query('SELECT 1', (err, res) => {
  console.log(err ? 'Error: ' + err.message : 'Success: ' + res.rows[0]);
  pool.end();
});
