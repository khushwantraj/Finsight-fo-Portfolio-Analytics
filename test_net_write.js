const net = require('net');
const path = process.env.SQL_HOST + '/.s.PGSQL.5432';
const client = net.createConnection({ path }, () => {
  console.log('Connected!');
  client.write('hello', (err) => {
    console.log(err ? 'Write err: ' + err : 'Write success');
  });
});
client.on('error', (err) => {
  console.error('Connection error:', err);
});
client.on('data', (data) => {
  console.log('Received:', data);
});
