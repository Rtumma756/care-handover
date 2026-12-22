const fs=require('fs');let p=0,f=0;const t=(n,c)=>{c?p++:(f++,console.log('FAIL',n))};
const cfg=fs.readFileSync('next.config.ts','utf8'),lay=fs.readFileSync('app/layout.tsx','utf8'),css=fs.readFileSync('app/globals.css','utf8');
t('csp',cfg.includes('Content-Security-Policy')&&cfg.includes("frame-ancestors 'none'")&&cfg.includes("object-src 'none'"));
t('mic self',cfg.includes('microphone=(self)'));t('media blob',cfg.includes("media-src 'self' blob:"));
t('headers',/X-Frame-Options.*DENY/.test(cfg)&&cfg.includes('nosniff')&&cfg.includes('poweredByHeader: false'));
t('beta synthetic',lay.includes('Beta Demo')&&lay.includes('Synthetic data only'));
t('touch overflow',css.includes('min-height: 44px')&&css.includes('overflow-x: hidden'));
t('no api routes',!fs.existsSync('app/api'));
console.log(`audit ${p}/${p+f}`);process.exit(f?1:0);
