const fs = require('fs');
const path = require('path');

// 1. Update layout.tsx
const layoutPath = path.join(__dirname, 'apps', 'web', 'app', 'layout.tsx');
let layout = fs.readFileSync(layoutPath, 'utf8');

// Add the CSS variable to the Poppins config
layout = layout.replace(
  /subsets: \["latin"\],/,
  `subsets: ["latin"],\n  variable: "--font-poppins",`
);

// Apply the variable to the body
layout = layout.replace(
  /className=\{poppins\.className\}/,
  `className={poppins.variable}`
);

fs.writeFileSync(layoutPath, layout, 'utf8');

// 2. Update globals.css
const cssPath = path.join(__dirname, 'apps', 'web', 'app', 'globals.css');
let css = fs.readFileSync(cssPath, 'utf8');

// Change font-family
css = css.replace(
  /font-family:Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif/,
  `font-family:var(--font-poppins), 'Poppins', sans-serif`
);

// We need to find the specific block for .primary-btn
// The block is at the bottom of the file in the overrides
const btnStyles = `
.primary-btn {
  background: linear-gradient(135deg, #2e1065 0%, var(--primary) 100%) !important;
  box-shadow: 0 8px 24px var(--primary-glow) !important;
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1) !important;
  border: 1px solid rgba(255,255,255,0.2) !important;
  border-radius: 99px !important;
  text-transform: uppercase;
  letter-spacing: 1px;
  font-weight: 700;
}
.primary-btn:hover {
  transform: translateY(-2px) scale(1.02) !important;
  box-shadow: 0 12px 32px rgba(79, 70, 229, 0.6) !important;
  filter: brightness(1.15) !important;
}
`;

// Append the new button styles which will override everything due to !important and being at the end
css += "\n" + btnStyles + "\n";

fs.writeFileSync(cssPath, css, 'utf8');
console.log('Fonts and Buttons updated successfully.');
