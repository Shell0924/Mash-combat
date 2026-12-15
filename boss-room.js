
const bossTools=document.getElementById('bossTools');
const bossHandle=document.getElementById('bossToolsHandle');
const bossPlayers=document.getElementById('bossPlayers');
const bossVitals=document.getElementById('bossVitals');
const bossActions=document.getElementById('bossActions');
let bossFighters=[];
let logoSequence='';
let devSequence='';
let devKeyTime=0;

function enterBossRoom(){
  bossFighters=[selection.p1,selection.p2].map((id,index)=>({id,cpu:selection.cpu===index+1}));
  bossRoomActive=true;
  startGame();
}

function leaveBossRoom(){
  bossRoomActive=false;
  closeBossTools();
  logoSequence='';
  devSequence='';
}

function matchLogoLetter(letter){
  logoSequence+=''+letter;
  if(!'boss'.startsWith(logoSequence))logoSequence=letter==='b'?'b':'';
  if(logoSequence==='boss'){
    logoSequence='';
    enterBossRoom();
  }
}

document.querySelectorAll('.title-logo button').forEach(button=>{
  button.onclick=()=>matchLogoLetter(button.dataset.letter);
});

addEventListener('keydown',event=>{
  if(event.repeat||event.ctrlKey||event.altKey||event.metaKey)return;
  const letter=event.key.toLowerCase();
  if(!titleScreen.hidden&&titleScreen.classList.contains('active')&&/^[a-z]$/.test(letter)){
    matchLogoLetter(letter);
    return;
  }
  if(!bossRoomActive||event.target.closest?.('input,select,textarea,[contenteditable]'))return;
  if(letter==='escape'&&!bossTools.hidden){
    closeBossTools();
    return;
  }
  if(!/^[a-z]$/.test(letter))return;
  if(event.timeStamp-devKeyTime>1600)devSequence='';
  devKeyTime=event.timeStamp;
  devSequence+=letter;
  if(!'dev'.startsWith(devSequence))devSequence=letter==='d'?'d':'';
  if(devSequence==='dev'){
    devSequence='';
    bossTools.hidden?openBossTools():closeBossTools();
  }
});

function openBossTools(){
  bossTools.hidden=false;
  syncBossTools();
  fitBossTools();
  document.getElementById('bossToolsClose').focus();
}

function closeBossTools(){
  if(bossTools.contains(document.activeElement))document.activeElement.blur();
  bossTools.hidden=true;
  bossTools.style.removeProperty('left');
  bossTools.style.removeProperty('top');
  clearMatchInput();
}
document.getElementById('bossToolsClose').onclick=closeBossTools;
bossTools.addEventListener('focusin',clearMatchInput);

const characterOptions=Object.entries(chars).map(([id,char])=>'<option value="'+id+'">'+char.name+'</option>').join('');
bossPlayers.innerHTML=bossPlayersMarkup();
function bossPlayersMarkup(){
  return [1,2].map(player=>'<fieldset><legend>'+player+'P</legend>'+
    '<label>캐릭터 <select data-control="id">'+characterOptions+'</select></label>'+
    '<label>조작 <select data-control="cpu"><option value="human">사람</option><option value="cpu">CPU</option></select></label></fieldset>').join('');
}
const bossPlayerFields=[...bossPlayers.querySelectorAll('fieldset')];
bossPlayerFields.forEach((field,index)=>{
  field.onchange=event=>{
    if(!bossRoomActive)return;
    const f=fighters[index];
    const config=bossFighters[index];
    if(event.target.dataset.control==='cpu'){
      config.cpu=event.target.value==='cpu';
      f.cpu=config.cpu?new CpuController():null;
      f.cpuInput={};
      f.snapshot();
      refreshFighterHud(f);
    }else{
      config.id=event.target.value;
      if(running)replaceBossFighter(index,config);
    }
    syncBossTools();
  };
});

function replaceBossFighter(index,config){
  const old=fighters[index];
  const opponent=fighters[1-index];
  const now=performance.now();
  if(old.swordRush)old.stopSwordRush(now);
  if(opponent.swordRush?.target===old)opponent.stopSwordRush(now);
  const replacement=new Fighter(old.player,config.id,old.x,config.cpu);
  replacement.y=old.y;
  replacement.facing=old.facing;
  replacement.snapshot();
  fighters[index]=replacement;
  projectiles=projectiles.filter(p=>p.owner!==old&&p.target!==old);
  effects=effects.filter(effect=>effect.owner!==old);
  refreshFighterHud(replacement);
}

function syncBossTools(){
  bossPlayerFields.forEach((field,index)=>{
    const {id,cpu}=bossFighters[index];
    field.querySelector('[data-control="id"]').value=id;
    field.querySelector('[data-control="cpu"]').value=cpu?'cpu':'human';
  });
  for(const button of bossActions.querySelectorAll('button')){
    button.disabled=!running&&button.dataset.action!=='reset';
  }
  updateBossVitals();
}

function updateBossVitals(){
  if(bossTools.hidden)return;
  const text=fighters.map(f=>f.player+'P HP '+Math.ceil(f.hp)+'/'+f.maxHp+' · SP '+Math.floor(f.ult)+'%').join(' / ');
  if(bossVitals.textContent!==text)bossVitals.textContent=text;
}

bossActions.onclick=event=>{
  const action=event.target.closest('button')?.dataset.action;
  if(!bossRoomActive||!action)return;
  if(action==='reset'){
    startGame();
    return;
  }
  if(!running)return;
  const fighter=fighters[Number(document.getElementById('bossTarget').value)];
  const amount=document.getElementById('bossAmount').valueAsNumber;
  switch(action){
    case 'restore':
      fighter.hp=fighter.maxHp;
      fighter.ult=100;
      break;
    case 'cooldowns':
      for(const skill of Object.keys(fighter.cd))fighter.cd[skill]=fighter.cdStart[skill]=0;
      fighter.archerShotReady=fighter.archerShotStart=0;
      break;
    default:
      if(!Number.isFinite(amount)||amount<=0)return;
      switch(action){
        case 'damage': fighter.takeRaw(amount); break;
        case 'heal': fighter.hp=Math.min(fighter.maxHp,fighter.hp+amount); break;
        case 'lowerHp': fighter.hp=Math.max(1,fighter.hp-amount); break;
        case 'raiseSp': fighter.ult=Math.min(100,fighter.ult+amount); break;
        case 'lowerSp': fighter.ult=Math.max(0,fighter.ult-amount); break;
      }
  }
  syncBossTools();
};

function positionBossTools(left,top){
  bossTools.style.left=Math.max(0,Math.min(left,innerWidth-bossTools.offsetWidth))+'px';
  bossTools.style.top=Math.max(0,Math.min(top,innerHeight-bossTools.offsetHeight))+'px';
}
function fitBossTools(){
  if(bossTools.hidden)return;
  const {left,top}=bossTools.getBoundingClientRect();
  positionBossTools(left,top);
}
let bossDrag;
bossHandle.addEventListener('pointerdown',event=>{
  if(event.button!==0||event.target.closest('button'))return;
  const {left,top}=bossTools.getBoundingClientRect();
  bossDrag={id:event.pointerId,x:event.clientX-left,y:event.clientY-top};
  bossHandle.setPointerCapture(event.pointerId);
});
bossHandle.addEventListener('pointermove',event=>{
  if(bossDrag?.id===event.pointerId)positionBossTools(event.clientX-bossDrag.x,event.clientY-bossDrag.y);
});
bossHandle.addEventListener('lostpointercapture',()=>{bossDrag=null;});
addEventListener('resize',fitBossTools);
