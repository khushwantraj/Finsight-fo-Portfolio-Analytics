const fs = require('fs');
let code = fs.readFileSync('components/InvestmentPortfolio.tsx', 'utf-8');

// Find renderRiskProfile at the top of the file
const startIdx = code.indexOf('const renderRiskProfile = () => {');
const endIdx = code.indexOf('    };\n', startIdx) + 7;

const riskProfileFunc = code.substring(startIdx, endIdx);

// Remove it from the top
code = code.substring(0, startIdx) + code.substring(endIdx);

// Insert it into InvestmentPortfolio component body
const compStart = code.indexOf('const InvestmentPortfolio: React.FC<InvestmentPortfolioProps> = ({');
const targetIdx = code.indexOf('{', compStart) + 1; // beginning of the component body
const afterVarsIdx = code.indexOf('const handleAddInvestment', targetIdx); // put it before some functions

code = code.substring(0, afterVarsIdx) + '\n  ' + riskProfileFunc + '\n' + code.substring(afterVarsIdx);

fs.writeFileSync('components/InvestmentPortfolio.tsx', code);
