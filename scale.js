const fs = require('fs');
const path = require('path');

const cssPath = path.join(__dirname, 'apps', 'web', 'app', 'globals.css');
let css = fs.readFileSync(cssPath, 'utf8');

const SCALE_FACTOR = 0.9;

css = css.replace(/(\d+)px/g, (match, p1) => {
  const val = parseInt(p1, 10);
  if (val === 1 || val === 0) return match; // don't scale 1px borders or 0px
  return Math.round(val * SCALE_FACTOR) + 'px';
});

fs.writeFileSync(cssPath, css, 'utf8');
console.log('CSS scaled successfully by ' + SCALE_FACTOR + 'x.');
