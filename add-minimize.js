const fs = require('fs');
let css = fs.readFileSync('apps/web/app/globals.css', 'utf8');

const additionalStyles = `
/* Sidebar Minimize Styles */
.sidebar { transition: width 0.3s ease; }
.main-area { transition: margin-left 0.3s ease; }

.sidebar.minimized { 
  width: 90px; 
  padding: 21px 12px; 
  align-items: center; 
}
.sidebar.minimized .brand strong, 
.sidebar.minimized .brand small, 
.sidebar.minimized .nav-title, 
.sidebar.minimized .side-nav a span:not(.nav-dot), 
.sidebar.minimized .user-mini b, 
.sidebar.minimized .user-mini span,
.sidebar.minimized .logout-icon { 
  display: none; 
}
.sidebar.minimized .brand {
  padding-left: 0;
  padding-right: 0;
  justify-content: center;
}
.sidebar.minimized .nav-dot { margin: 0 auto; }
.sidebar.minimized .side-nav a { justify-content: center; padding: 12px; }
.main-area.minimized { margin-left: 90px; }
.sidebar.minimized .user-mini { padding: 8px; justify-content: center; background: transparent; border: none; }
.sidebar-toggle {
  background: rgba(255, 255, 255, 0.05);
  border: none;
  color: #94a3b8;
  cursor: pointer;
  padding: 6px;
  border-radius: 6px;
  margin-top: 12px;
  display: flex;
  justify-content: center;
  align-items: center;
  transition: all 0.2s;
}
.sidebar-toggle:hover {
  background: rgba(255, 255, 255, 0.1);
  color: #fff;
}
`;

css += "\n" + additionalStyles;
fs.writeFileSync('apps/web/app/globals.css', css);
console.log('Added minimize styles.');
