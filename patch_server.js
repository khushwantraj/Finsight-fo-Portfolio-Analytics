const fs = require('fs');
let code = fs.readFileSync('server.ts', 'utf-8');
code = code.replace('// ---------- API ROUTES ----------', `// ---------- API ROUTES ----------\n  app.get("/api/key", (req, res) => {\n    res.json({ apiKey: process.env.API_KEY || process.env.GEMINI_API_KEY || "" });\n  });`);
fs.writeFileSync('server.ts', code);
