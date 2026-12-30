const fs = require('fs');
const path = require('path');

const SCALE_FACTOR = 0.9;

function processDir(dir) {
  const files = fs.readdirSync(dir);
  for (const file of files) {
    const fullPath = path.join(dir, file);
    if (fs.statSync(fullPath).isDirectory()) {
      processDir(fullPath);
    } else if (fullPath.endsWith('.tsx') || fullPath.endsWith('.ts')) {
      let content = fs.readFileSync(fullPath, 'utf8');
      
      const newContent = content.replace(/(["'`])(\d+)px\1/g, (match, quote, p1) => {
        const val = parseInt(p1, 10);
        if (val === 1 || val === 0) return match;
        return quote + Math.round(val * SCALE_FACTOR) + 'px' + quote;
      });

      if (newContent !== content) {
        fs.writeFileSync(fullPath, newContent, 'utf8');
        console.log('Scaled inline styles in ' + fullPath);
      }
    }
  }
}

processDir(path.join(__dirname, 'apps', 'web', 'app'));
processDir(path.join(__dirname, 'apps', 'web', 'components'));
console.log('Inline TSX styles scaled successfully.');
