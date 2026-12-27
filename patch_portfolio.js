const fs = require('fs');
let code = fs.readFileSync('components/InvestmentPortfolio.tsx', 'utf-8');

// Find renderRiskProfile and move it out of StatCard if it's there
const statCardStart = code.indexOf('const StatCard: React.FC');
const statCardEnd = code.indexOf('export default InvestmentPortfolio;', statCardStart);
// Wait, renderRiskProfile should be inside InvestmentPortfolio component, not StatCard!

// Let's just fix it properly using sed or string replacement
// Let's replace the whole StatCard definition if it's messed up.
