const fs = require('fs');
let code = fs.readFileSync('components/InvestmentPortfolio.tsx', 'utf-8');

// Find renderRiskProfile at the top of the file
const startIdx = code.indexOf('  const renderRiskProfile = () => {');
const endIdx = code.indexOf('    };\n', startIdx) + 7;

const riskProfileFunc = code.substring(startIdx, endIdx);

// Remove it from the top
code = code.substring(0, startIdx) + code.substring(endIdx);

// Insert it into InvestmentPortfolio component body
const targetStr = 'const [recentlyChangedId, setRecentlyChangedId] = useState<string | null>(null);';
const targetIdx = code.indexOf(targetStr) + targetStr.length;

code = code.substring(0, targetIdx) + '\n\n  ' + riskProfileFunc + '\n' + code.substring(targetIdx);

fs.writeFileSync('components/InvestmentPortfolio.tsx', code);
