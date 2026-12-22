(()=>{
const sheet=document.getElementById('mainSheet'), splash=document.getElementById('splash');
const root=document.documentElement;
root.classList.add('boot');
const timeout=setTimeout(()=>{root.classList.remove('boot');splash.remove();window.dispatchEvent(new Event('sd-ready-theme'))},12000);
const styles=new Promise(resolve=>{
 sheet.addEventListener('load',resolve,{once:true});
 sheet.addEventListener('error',resolve,{once:true});
 sheet.media='all';
 if(sheet.sheet)resolve();
});
Promise.all([styles,new Promise(r=>setTimeout(r,3000)),new Promise(r=>document.addEventListener('DOMContentLoaded',r,{once:true}))]).then(()=>{
 clearTimeout(timeout);
 root.classList.remove('boot');splash.remove();
 window.dispatchEvent(new Event('sd-ready-theme'));
});
})();
function sizeAccess(){
 const viewport=window.visualViewport;
 document.documentElement.style.setProperty('--accessHeight',(viewport?viewport.height:window.innerHeight)+'px');
}
sizeAccess();
(window.visualViewport||window).addEventListener('resize',sizeAccess);
