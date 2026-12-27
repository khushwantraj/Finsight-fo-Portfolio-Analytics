const fs = require('fs');
let code = fs.readFileSync('components/VoiceAssistant.tsx', 'utf-8');

code = code.replace(/message\.toolCall\.functionCalls/g, 'message.toolCall?.functionCalls');
code = code.replace(/message\.serverContent\?\.modelTurn\?\.parts\[0\]\?\.inlineData\?\.data/g, 'message.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data');

fs.writeFileSync('components/VoiceAssistant.tsx', code);
