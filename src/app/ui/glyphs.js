'use strict';
for(const [key,d] of Object.entries({
 'new-task':'M4 19l-1 3 4-2a10 10 0 1 0-3-3z M12 7v10M7 12h10',
 'chat-lines':'M4 3h16q1 0 1 1v16q0 1-1 1H4q-1 0-1-1V4q0-1 1-1z M7 8h10M7 12h6M7 16h9',
 wand:'M2 19L16 5l3 3L5 22z M13 8l3 3 M6 2v5M3.5 4.5h5M19 14v6M16 17h6M20 1v3M18.5 2.5h3',
 hand:'M7 12V5a1.5 1.5 0 0 1 3 0v6-8a1.5 1.5 0 0 1 3 0v8-7a1.5 1.5 0 0 1 3 0v8-5a1.5 1.5 0 0 1 3 0v7c0 11-11 9-14 4l-3-5c-1-2 1-3 2-2l3 3z',
 brain:'M12 5c0-5-7-4-7 1-3 1-3 4-2 6-2 2-1 6 2 6 0 5 7 5 7 1V5c0-5 7-4 7 1 3 1 3 4 2 6 2 2 1 6-2 6 0 5-7 5-7 1 M5 6q0 2 2 2M19 6q0 2-2 2M5 18q0-3 2-3M19 18q0-3-2-3'
}))icons[key]='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="'+d+'"/></svg>';
function fileGlyph(path){
 const ext=path.split('.').pop().toLowerCase();
 const color={js:'#fdd835',ts:'#66baff',html:'#ff6720',css:'#ac8bf2',py:'#79bcee'}[ext];
 return color?'<i class="fileBadge" style="background:'+color+'">'+(ext==='html'?'5':ext.toUpperCase())+'</i>':icon('file-code')
}
