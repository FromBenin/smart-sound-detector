'use strict';
const state={loading:false,busy:false,running:false};
function refresh(){}
let theme='dark';try{theme=JSON.parse(localStorage.getItem('ssd_v2_theme'))==='light'?'light':'dark';}catch{}
function setTheme(){document.body.classList.toggle('light',theme==='light');document.getElementById('theme').textContent=theme==='light'?'☾':'☀';document.getElementById('theme').setAttribute('aria-label','Switch to '+(theme==='light'?'dark':'light')+' theme');try{localStorage.setItem('ssd_v2_theme',JSON.stringify(theme));}catch{}}
setTheme();document.getElementById('theme').onclick=()=>{theme=theme==='dark'?'light':'dark';setTheme();};

window.addEventListener('storage',event=>{if(event.key===null||event.key==='ssd_v2_theme'){try{theme=JSON.parse(localStorage.getItem('ssd_v2_theme'))==='light'?'light':'dark';}catch{theme='dark';}setTheme();}});
