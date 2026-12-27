const fs = require('fs');
let code = fs.readFileSync('App.tsx', 'utf-8');

// Fix setCurrentUser
code = code.replace(/setCurrentUser\(prev => prev \? \(\{ \.\.\.prev, \.\.\.updatedFields \}\) : null\);/, 'setCurrentUser(prev => ({ ...prev, ...updatedFields }));');

// Fix toggleCurrency
code = code.replace(/const toggleCurrency = \(\) => \{[\s\S]*?\};\n/, '');

// Fix Header Props
code = code.replace(/<Header[\s\S]*?\/>/, '<Header activePage={activePage} setActivePage={setActivePage} user={currentUser} toggleCurrency={() => {}} currency={currency} />');

fs.writeFileSync('App.tsx', code);
