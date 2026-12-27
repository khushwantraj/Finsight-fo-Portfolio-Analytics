const net = require('net');
const path = process.env.SQL_HOST + '/.s.PGSQL.5432';
const client = net.createConnection({ path }, () => {
  console.log('Connected!');
  
  const pg = require('pg');
  const Client = pg.Client;
  const c = new Client({
    user: process.env.SQL_USER,
    password: process.env.SQL_PASSWORD,
    database: process.env.SQL_DB_NAME,
    stream: client // pass the already connected stream!
  });
  c.connect(err => {
    console.log(err ? 'Error: ' + err.message : 'Success!');
    c.end();
  });
});
client.on('error', (err) => {
  console.error('Connection error:', err);
});
