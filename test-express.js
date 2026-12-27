const express = require('express');
const app = express();
try {
  app.get('*all', (req, res) => res.send('ok'));
  console.log('Registered *all');
} catch (e) {
  console.error(e);
}
try {
  app.get('/*', (req, res) => res.send('ok'));
  console.log('Registered /*');
} catch (e) {
  console.error(e);
}
try {
  app.get('(.*)', (req, res) => res.send('ok'));
  console.log('Registered (.*)');
} catch (e) {
  console.error(e);
}
