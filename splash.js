const splashNode=document.getElementById('splash');
function finishSplash(){splashNode.remove()}
splashNode.addEventListener('animationend',event=>{if(event.target===splashNode)finishSplash()});
setTimeout(finishSplash,3200);
function sizeAccess(){
 const viewport=window.visualViewport;
 document.documentElement.style.setProperty('--accessHeight',(viewport?viewport.height:window.innerHeight)+'px');
}
sizeAccess();
(window.visualViewport||window).addEventListener('resize',sizeAccess);
