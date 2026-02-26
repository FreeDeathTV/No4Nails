const fs = require('fs');
const path = require('path');

const nextStandaloneDir = path.join(__dirname, '..', '.next', 'standalone');
const nextStaticDir = path.join(__dirname, '..', '.next', 'static');
const nextModuleDir = path.join(__dirname, '..', 'node_modules', 'next');
const publicDir = path.join(__dirname, '..', 'public');

function validatePath(p, description) {
  if (!fs.existsSync(p)) {
    console.error(`Error: Missing ${description} at ${p}. Run "npm run build" before packaging.`);
    process.exit(1);
  }
}

validatePath(nextStandaloneDir, 'Next.js standalone output');
validatePath(path.join(nextStandaloneDir, 'server.js'), 'Next.js server entry');
validatePath(nextStaticDir, 'Next.js static assets');
validatePath(publicDir, 'Next.js public assets');
validatePath(path.join(nextModuleDir, 'package.json'), 'Next.js node module');

console.log('✅ Next.js standalone and static assets found. Proceeding to packaging.');
