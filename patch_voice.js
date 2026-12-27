const fs = require('fs');
let code = fs.readFileSync('components/VoiceAssistant.tsx', 'utf-8');

// Replace the process.env check
code = code.replace(/if \(!process\.env\.API_KEY\) \{\s*console\.warn\("API_KEY environment variable not set\. Voice assistant will not work\."\);\s*\}/, "");

// Replace the startSession logic to fetch the key
code = code.replace(/if \(!process\.env\.API_KEY\) \{[\s\S]*?setStatus\("API Key Missing"\);[\s\S]*?return;[\s\S]*?\}/, `
            const keyRes = await fetch('/api/key');
            const keyData = await keyRes.json();
            if (!keyData.apiKey) {
                console.error("API Key missing on server");
                setStatus("API Key Missing");
                setIsProcessing(false);
                setTimeout(() => setIsActive(false), 2000);
                return;
            }
`);

code = code.replace(/const ai = new GoogleGenAI\(\{ apiKey: process\.env\.API_KEY \}\);/, "const ai = new GoogleGenAI({ apiKey: keyData.apiKey });");

fs.writeFileSync('components/VoiceAssistant.tsx', code);
