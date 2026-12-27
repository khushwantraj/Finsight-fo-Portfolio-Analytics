const fs = require('fs');
let code = fs.readFileSync('components/InvestmentPortfolio.tsx', 'utf-8');

// Find the start and end of renderRiskProfile
const startIdx = code.indexOf('const renderRiskProfile = () => {');
const endIdx = code.indexOf('    };\n\n    return (', startIdx) + 6;

const riskProfileFunc = code.substring(startIdx, endIdx);

// Remove it from StatCard
code = code.replace(riskProfileFunc, '');

// Insert it into InvestmentPortfolio
const targetIdx = code.indexOf('const renderInvestmentList = () => {');
code = code.substring(0, targetIdx) + riskProfileFunc + '\n\n  ' + code.substring(targetIdx);

fs.writeFileSync('components/InvestmentPortfolio.tsx', code);
