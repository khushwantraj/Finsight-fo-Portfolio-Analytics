const fs = require('fs');
let code = fs.readFileSync('index.tsx', 'utf-8');
if (!code.includes('Object.defineProperty(window, "fetch"')) {
  code = `// Patch fetch for @google/genai bug
if (typeof window !== 'undefined' && window.fetch) {
  try {
    Object.defineProperty(window, 'fetch', {
      value: window.fetch,
      writable: true,
      configurable: true
    });
  } catch (e) {
    console.warn('Failed to patch fetch', e);
  }
}
` + code;
  fs.writeFileSync('index.tsx', code);
}
console.log('Patched index.tsx');
