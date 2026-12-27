const fs = require('fs');
let code = fs.readFileSync('server.ts', 'utf-8');
code = code.replace('app.post("/api/gemini"', `app.get("/api/key", (req, res) => { res.json({ apiKey: process.env.API_KEY || process.env.GEMINI_API_KEY || "" }); });\n  app.post("/api/gemini"`);
fs.writeFileSync('server.ts', code);
