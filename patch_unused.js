const fs = require('fs');
let code = fs.readFileSync('App.tsx', 'utf-8');
code = code.replace(/import React, \{ useState, useMemo, useCallback, useEffect \} from 'react';/, "import React, { useState, useMemo } from 'react';");
code = code.replace(/import \{ calculatePersonalFinanceData, setCurrency \} from '\.\/utils\/calculations';/, "import { calculatePersonalFinanceData } from './utils/calculations';");
fs.writeFileSync('App.tsx', code);
