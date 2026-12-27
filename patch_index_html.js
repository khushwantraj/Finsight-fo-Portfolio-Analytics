const fs = require('fs');
let code = fs.readFileSync('index.html', 'utf-8');
if (!code.includes('Object.defineProperty(window, "fetch"')) {
  code = code.replace('<head>', '<head>\n    <script>\n        Object.defineProperty(window, "fetch", { value: window.fetch, writable: true, configurable: true });\n    </script>');
  fs.writeFileSync('index.html', code);
}
