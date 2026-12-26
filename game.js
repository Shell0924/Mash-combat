const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const titleScreen = document.getElementById('titleScreen');
const selectScreen = document.getElementById('selectScreen');
const gameScreen = document.getElementById('gameScreen');
const resultPanel = document.getElementById('resultPanel');
const roundText = document.getElementById('roundText');
const gameSettingsBtn = document.getElementById('gameSettingsBtn');
const gameSettingsPanel = document.getElementById('gameSettingsPanel');

const chars = {
  swordsman:{name:'검사',role:'근접 돌진형',color:'#ef5350',accent:'#ffffff',hp:1100,speed:330,jump:670,desc:'대각선 베기와 돌진을 이어 붙여 가까운 거리에서 강하게 압박한다.'},
  archer:{name:'궁수',role:'원거리 연사형',color:'#36b86f',accent:'#c9ff52',hp:930,speed:345,jump:680,desc:'화살 연사와 충전 다중사, 맵 전체를 덮는 화살비로 거리를 지배한다.'},
  valkyrie:{name:'발키리',role:'강화 변신형',color:'#7188ff',accent:'#ffe36d',hp:1050,speed:320,jump:700,desc:'도끼를 사용하는 돌진형 전사. 궁극기로 강림하면 일정 시간 모든 기술이 강화된다.'},
  mage:{name:'법사',role:'원소 전환형',color:'#a862e8',accent:'#71e7ff',hp:920,speed:305,jump:655,desc:'불·얼음·전기·땅을 전환하며 상태이상을 걸고 순간이동으로 거리를 조절한다.'}
};
const spriteSheets={};
Object.keys(chars).forEach(id=>{
  const image=new Image();
  image.src=`assets/sprites/${id}-armless-combat.png`;
  spriteSheets[id]=image;
});

let selection={p1:'swordsman',p2:'archer',map:0,cpu:{p1:false,p2:false}};
let activePlayer='p1';
let bossRoomActive=false,matchFrame=0;
const keys={};
const blocked=['KeyW','KeyA','KeyD','KeyQ','KeyE','KeyR','KeyF','KeyS','KeyI','KeyJ','KeyL','KeyU','KeyO','KeyP','Semicolon','KeyK','Space'];
const jumpKeys=new Set(['KeyW','KeyI']);
const jumpPresses=new Set();
addEventListener('keydown',e=>{
  if(!running||e.target.closest?.('input,select,textarea,[contenteditable]')||!blocked.includes(e.code))return;
  if(jumpKeys.has(e.code)&&!keys[e.code])jumpPresses.add(e.code);
  keys[e.code]=true;e.preventDefault();
});
addEventListener('keyup',e=>{keys[e.code]=false;if(running&&!e.target.closest?.('input,select,textarea,[contenteditable]')&&blocked.includes(e.code))e.preventDefault();});
addEventListener('blur',()=>{for(const code of blocked)keys[code]=false;jumpPresses.clear();});

function buildRoster(){
  const el=document.getElementById('characterRoster'); el.innerHTML='';
  Object.entries(chars).forEach(([id,c],index)=>{
    const card=document.createElement('article'); card.className='char-card'; card.dataset.id=id;
    card.tabIndex=0; card.setAttribute('role','group'); card.setAttribute('aria-label',`${c.name}. 좌클릭으로 1P 선택, 우클릭으로 2P 선택`); card.title='좌클릭: 1P 선택 · 우클릭: 2P 선택';
    card.innerHTML=`<div class="char-card-top"><span class="roster-index">0${index+1}</span><span class="char-icon char-icon--portrait" style="--char-color:${c.color}"><img src="assets/sprites/${id}-portrait.png" alt=""></span><span class="char-card-arrow">↗</span></div><strong>${c.name}</strong><small>${c.role}</small><div class="char-assign"><button type="button" data-player="p1">1P 선택</button><button type="button" data-player="p2">2P 선택</button></div>`;
    card.onclick=event=>{if(event.target.closest('button'))return;selection.p1=id;activePlayer='p1';updateSelect();};
    card.oncontextmenu=event=>{event.preventDefault();selection.p2=id;activePlayer='p2';updateSelect();};
    card.onkeydown=event=>{if(event.target===card&&(event.key==='Enter'||event.key===' ')){event.preventDefault();selection.p1=id;activePlayer='p1';updateSelect();}};
    card.querySelectorAll('[data-player]').forEach(button=>button.onclick=event=>{event.stopPropagation();selection[button.dataset.player]=id;activePlayer=button.dataset.player;updateSelect();});
    el.appendChild(card);
  });
  for(let index=4;index<8;index++){
    const card=document.createElement('article');
    card.className='char-card unreleased-card';
    card.setAttribute('aria-disabled','true');
    card.innerHTML=`<div class="char-card-top"><span class="roster-index">0${index+1}</span><span class="char-icon unreleased-icon"><b>?</b></span><span class="char-card-arrow">…</span></div><strong>미공개</strong><small>개발 중</small><div class="unreleased-badge">미공개 · 개발 중</div>`;
    el.appendChild(card);
  }
}
for(const player of [1,2]){
  document.getElementById('p'+player+'Controller').onclick=event=>{
    event.stopPropagation();
    const slot='p'+player;
    selection.cpu[slot]=!selection.cpu[slot];
    updateSelect();
  };
}
function updateSelect(){
  ['p1','p2'].forEach(p=>{
    const id=selection[p],c=chars[id];
    const cpu=selection.cpu[p];
    const controller=document.getElementById(p+'Controller');
    controller.textContent=cpu?'CPU':'사람';
    controller.setAttribute('aria-pressed',String(cpu));
    document.getElementById(`${p}NameSelect`).textContent=c.name;
    document.getElementById(`${p}Role`).textContent=c.role;
    document.getElementById(`${p}Desc`).textContent=c.desc;
    const avatar=document.getElementById(`${p}Avatar`);
    avatar.textContent=c.name[0];avatar.style.setProperty('--avatar-color',c.color);avatar.style.setProperty('--avatar-accent',c.accent);
    document.getElementById(`${p}Preview`).classList.toggle('active-player',activePlayer===p);
    document.querySelectorAll(`#characterRoster .char-card`).forEach(card=>{
      card.classList.toggle(`${p}-selected`,card.dataset.id===id);
      card.querySelector(`[data-player="${p}"]`)?.classList.toggle('assigned',card.dataset.id===id);
    });
  });
}
const combatFrameWidth=208,combatFrameHeight=164;
const combatOriginX=94,combatOriginY=108;
const swordUltimateArt=new Image();
swordUltimateArt.src='assets/sprites/swordsman-armless-ultimate.png';
const valkyrieSpinArt=new Image();
valkyrieSpinArt.src='assets/sprites/valkyrie-armless-spin.png';
const valkyrieSpinColumns=12;
const awakenedAttackRate=1.25;
function valkyrieSpinProgress(elapsed,awakened){
  const cycle=awakened?288:432;
  return (Math.max(0,elapsed)%cycle)/cycle;
}
const swordUltimate={start:50,dashEnd:310,slash:350,end:520,speed:820,reach:62};
const swordUltimateFrames=[0,50,112,220,swordUltimate.dashEnd,332,swordUltimate.slash,452];
const spellArt=new Image();
spellArt.src='assets/sprites/mage-spells.png';
const combatArt=new Image();
combatArt.src='assets/sprites/combat-effects.png';
const goddessArt=new Image();
goddessArt.src='assets/sprites/valkyrie-goddess-armless.png';
const actionRows={basic:0,s1:1,s2:2,release:2,ult:3,dodge:4};
const neutralRows={swordsman:5,valkyrie:10,mage:20,archer:13};
// The timestamps mark pose changes, including contact and projectile release.
const actionFrames={
  swordsman:{
    basic:[0,36,72,116,165,215],s1:[0,46,96,145,200,260],
    s2:[0,35,72,143,222,278],ult:[0,55,130,196,260,330],
    dodge:[0,35,73,115,168,220]
  },
  valkyrie:{
    basic:[0,36,72,120,175,225],s1:[0,55,110,170,240,320],
    ult:[0,140,300,420,570,730],dodge:[0,30,65,105,160,220]
  },
  archer:{
    basic:[0,30,62,105,155,200],s1:[0,45,105,150,210,255],
    release:[0,23,48,100,151,207],ult:[0,75,145,205,350,465],
    dodge:[0,35,75,115,172,230]
  },
  mage:{
    basic:[0,28,60,95,150,200],s1:[0,35,70,115,165,216],
    s2:[0,32,75,130,195,265],ult:[0,55,110,165,220,275],
    dodge:[0,32,65,100,140,185]
  }
};
function chargedArrowCount(elapsed){
  return Math.min(8,Math.max(1,Math.floor(elapsed/340)+1));
}
function frameAt(timestamps,elapsed){
  let frame=0;
  while(frame+1<timestamps.length&&elapsed>=timestamps[frame+1])frame++;
  return frame;
}
function spritePose(f,now){
  const awakened=f.id==='valkyrie'&&now<f.awakenedUntil&&now>=f.awakenedFrom;
  const elapsed=now-f.spriteActionStart;
  const action=now<f.spriteActionUntil?f.spriteAction:'';
  if(f.id==='valkyrie'&&now<f.spinningUntil){
    return [2+(f.spinAwakened?5:0),Math.floor(valkyrieSpinProgress(elapsed,f.spinAwakened)*6)];
  }
  if(f.charging)return [4+chargedArrowCount(now-f.chargeStart),0];
  const timestamps=actionFrames[f.id][action];
  if(timestamps){
    const element=f.id==='mage'?f.element:0;
    const row=actionRows[action]+element*5+(awakened?5:0);
    const earthCast=f.id==='mage'&&action==='s2'&&f.element===3;
    const orbCast=f.id==='mage'&&action==='s2'&&f.element===2;
    const frame=earthCast&&elapsed>=595&&elapsed<645?3
      :frameAt(orbCast?[0,45,95,155,250,305]:timestamps,elapsed*f.spriteActionRate);
    if(action==='release')return [4+f.releaseArrowCount,Math.min(5,1+frame)];
    return [row,frame];
  }
  const idle=neutralRows[f.id]+(f.id==='mage'?f.element*4:awakened?4:0);
  if(!f.onGround)return [idle+2,f.vy<-430?0:f.vy<-200?1:f.vy<-45?2:f.vy<100?3:f.vy<280?4:5];
  if(now<f.landUntil)return [idle+3,Math.min(5,Math.floor((now-f.landUntil+135)/23))];
  if(Math.abs(f.vx)>55)return [idle+1,Math.floor(f.stepDistance/(76/6))%6];
  return [idle,Math.floor(now/180)%6];
}
function drawSpriteCharacter(f,now){
  const useUltimate=f.id==='swordsman'&&f.spriteAction==='ult'
    &&now<f.spriteActionUntil&&swordUltimateArt.naturalWidth;
  const useSpin=f.id==='valkyrie'&&now<f.spinningUntil&&valkyrieSpinArt.naturalWidth;
  const sheet=useUltimate?swordUltimateArt:useSpin?valkyrieSpinArt:spriteSheets[f.id];
  if(!sheet?.complete||!sheet.naturalWidth)return false;
  let row,frame;
  if(useSpin){
    const awakened=f.spinAwakened;
    row=awakened?1:0;
    frame=Math.floor(valkyrieSpinProgress(now-f.spriteActionStart,awakened)*valkyrieSpinColumns);
  }else if(useUltimate){
    row=0;
    frame=frameAt(swordUltimateFrames,now-f.spriteActionStart);
  }else{
    [row,frame]=spritePose(f,now);
  }
  ctx.drawImage(sheet,frame*combatFrameWidth,row*combatFrameHeight,
    combatFrameWidth,combatFrameHeight,-combatOriginX,f.h/2-combatOriginY,combatFrameWidth,combatFrameHeight);
  return true;
}
document.querySelectorAll('.fighter-preview').forEach(panel=>panel.onclick=()=>{activePlayer=panel.id==='p1Preview'?'p1':'p2';updateSelect();});
buildRoster();updateSelect();
const creditsDialog = document.getElementById('creditsDialog');
document.getElementById('creditsBtn').addEventListener('click', () => creditsDialog.showModal());

const pvpBtn=document.getElementById('pvpBtn');
const pvpOptions=document.getElementById('pvpOptions');
const localPvpBtn=document.getElementById('localPvpBtn');
function setPvpOptions(open){
  pvpBtn.hidden=open;
  pvpBtn.setAttribute('aria-expanded',String(open));
  pvpOptions.hidden=!open;
}
pvpBtn.onclick=()=>{setPvpOptions(true);localPvpBtn.focus();};
document.addEventListener('pointerdown', event => {
  if (!pvpOptions.hidden && !pvpOptions.contains(event.target)) {
    setPvpOptions(false);
  }
}, true);
const titleMenu = titleScreen.querySelector('.title-menu');
pvpBtn.addEventListener('blur', () => pvpBtn.classList.remove('returned-by-escape'));
document.addEventListener('keydown', event => {
  if (!titleScreen.classList.contains('active') || creditsDialog.open ||
      event.altKey || event.ctrlKey || event.metaKey) return;

  if (event.key === 'Escape' && !pvpOptions.hidden) {
    setPvpOptions(false);
    pvpBtn.classList.add('returned-by-escape');
    pvpBtn.focus();
    return;
  }
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;

  event.preventDefault();
  pvpBtn.classList.remove('returned-by-escape');
  const buttons = [...titleMenu.querySelectorAll('button:enabled')]
    .filter(button => !button.closest('[hidden]'));
  const current = buttons.indexOf(document.activeElement);
  const step = event.key === 'ArrowDown' ? 1 : -1;
  const next = current === -1 ? (step === 1 ? buttons[0] : buttons.at(-1)) : buttons[current + step];
  if (!next) return;
  if (!pvpOptions.contains(next)) setPvpOptions(false);
  next.focus();
});
localPvpBtn.onclick=()=>{
  setPvpOptions(false);
  titleScreen.classList.remove('active');
  titleScreen.hidden=true;
  selectScreen.hidden=false;
  selectScreen.classList.add('active');
};
function returnToTitle(){
  leaveBossRoom();
  cancelAnimationFrame(matchFrame);
  running=false;
  titleScreen.hidden=false;
  titleScreen.classList.add('active');
  setPvpOptions(false);
  selectScreen.classList.remove('active');
  selectScreen.hidden=true;
  gameScreen.classList.remove('active');
  gameScreen.hidden=true;
  resultPanel.classList.add('hidden');
  gameSettingsPanel.hidden=true;
  gameSettingsBtn.setAttribute('aria-expanded','false');
}
document.getElementById('selectTitleBtn').onclick=returnToTitle;
gameSettingsBtn.onclick=()=>{
  gameSettingsPanel.hidden=!gameSettingsPanel.hidden;
  gameSettingsBtn.setAttribute('aria-expanded',String(!gameSettingsPanel.hidden));
};
document.getElementById('titleFromGameBtn').onclick=returnToTitle;
document.querySelectorAll('.map-btn').forEach(b=>b.onclick=()=>{selection.map=+b.dataset.map;document.querySelectorAll('.map-btn').forEach(x=>x.classList.toggle('active',x===b));});
document.getElementById('startBtn').onclick=startGame;
document.getElementById('rematchBtn').onclick=startGame;
document.getElementById('selectBtn').onclick=()=>{leaveBossRoom();cancelAnimationFrame(matchFrame);running=false;gameScreen.classList.remove('active');gameScreen.hidden=true;selectScreen.hidden=false;selectScreen.classList.add('active');};

const maps=[
  [[0,610,190,40],[1020,610,180,40],[250,535,260,30],[690,530,280,30],[25,385,170,30],[1000,370,170,30],[350,420,170,28],[720,420,160,28],[260,300,110,24],[820,300,110,24],[360,205,480,20]],
  [[0,610,250,40],[950,610,250,40],[300,535,220,28],[680,535,220,28],[110,440,220,26],[870,440,220,26],[455,390,290,26],[230,285,150,24],[820,285,150,24],[490,190,220,24]]
];
const bossPlatforms=[
  [232,170,697,20],
  [108,280,222,20],[870,280,188,20],
  [0,390,64,19],[456,390,287,20],[1157,390,43,19],
  [188,500,855,30]
];
let fighters=[],projectiles=[],effects=[],platforms=[],running=false,last=0,winner=null;
const archerBasicWindup=62;
const archerBurstShots=[45,150,255];
const lightningOrb={windup:250,speed:900};

class Fighter{
  constructor(player,id,x,isCpu=false){
    this.cpu=isCpu?new CpuController():null;
    this.cpuInput={};
    const c=chars[id];
    Object.assign(this,{player,id,c,x,y:310,w:46,h:56,vx:0,vy:0,hp:c.hp,maxHp:c.hp,ult:0,facing:player===1?1:-1,onGround:false,inv:0,dodgeInv:0,hurtInv:0,lock:0,dead:false});
    this.cd={basic:0,s1:0,s2:0,ult:0,dodge:0};
    this.cdStart={basic:0,s1:0,s2:0,ult:0,dodge:0};
    this.archerShotReady=0;this.archerShotStart=0;
    this.prev={}; this.burnUntil=0; this.nextBurn=0; this.slowUntil=0; this.stunUntil=0; this.shockUntil=0; this.defDownUntil=0;
    this.spriteAction='';this.spriteActionStart=0;this.spriteActionUntil=0;this.spriteActionRate=1;
    this.stepDistance=0;this.landUntil=0;
    this.swordRush=null;this.carriedBy=null;
    this.awakenedUntil=0; this.awakenedFrom=0; this.element=0; this.chargeStart=0; this.releaseArrowCount=1; this.charging=false; this.spinningUntil=0; this.spinAwakened=false;
    this.bind=player===1?{left:'KeyA',right:'KeyD',jump:'KeyW',basic:'KeyQ',s1:'KeyE',s2:'KeyR',ult:'KeyF',dodge:'KeyS'}:{left:'KeyJ',right:'KeyL',jump:'KeyI',basic:'KeyU',s1:'KeyO',s2:'KeyP',ult:'Semicolon',dodge:'KeyK'};
  }
  down(name){return this.cpu?!!this.cpuInput[name]:!!keys[this.bind[name]]}
  pressed(name){return this.down(name)&&!this.prev[name]}
  released(name){return !this.down(name)&&!!this.prev[name]}
  snapshot(){for(const name of Object.keys(this.bind))this.prev[name]=this.down(name);}
  update(dt,now){
    if(this.dead)return;
    if(this.burnUntil>now&&now>=this.nextBurn){this.nextBurn=now+350;this.takeRaw(12);}
    if(this.dead||this.carriedBy){this.snapshot();return;}
    const stunned=now<this.stunUntil;

    // 궁수 2스킬 충전은 일반 행동 잠금(lock)과 별개로 계속 입력을 확인한다.
    // P/R을 누르고 있는 동안만 충전하고, 키를 떼는 순간에만 다중사를 발사한다.
    if(this.id==='archer'&&this.charging){
      // 다중사 충전 중에도 발키리 2스킬과 같은 비율(평소 이동속도의 42%)로 좌우 이동할 수 있다.
      // 충전 중에는 점프/다른 공격은 막고, 이동과 방향 전환만 허용한다.
      if(!stunned){
        const chargeSpeed=this.c.speed*(now<this.slowUntil?.62:1)*0.42;
        const chargeMove=(this.down('right')?1:0)-(this.down('left')?1:0);
        if(chargeMove){this.vx=chargeMove*chargeSpeed;this.facing=chargeMove}
        else this.vx*=0.72;
      }else this.vx*=0.55;
      if(this.released('s2'))this.releaseArcherCharge(now);
    }

    const spinning=this.id==='valkyrie'&&now<this.spinningUntil;
    if(!stunned&&spinning){
      // 도끼 돌리기 중에는 공격/점프 대신 평소보다 느린 속도로 좌우 이동만 가능하다.
      const spinSpeed=this.c.speed*(now<this.slowUntil?.62:1)*0.42;
      const m=(this.down('right')?1:0)-(this.down('left')?1:0);
      if(m){this.vx=m*spinSpeed;this.facing=m}else this.vx*=0.72;
    } else if(!stunned&&now>this.lock){
      const speed=this.c.speed*(now<this.slowUntil?.62:1);
      const m=(this.down('right')?1:0)-(this.down('left')?1:0);
      if(m&&!this.charging){this.vx=m*speed;this.facing=m}else if(!this.charging)this.vx*=0.72;
      const wantsJump=this.pressed('jump')||(!this.cpu&&jumpPresses.has(this.bind.jump));
      if(wantsJump&&this.onGround&&!this.charging){this.vy=-this.c.jump;this.onGround=false;}

      // 궁수 2스킬은 누르는 동안 충전, 떼는 순간 발사
      if(this.id==='archer'){
        if(this.pressed('s2')&&now>=this.cd.s2&&!this.charging){
          this.charging=true;
          this.chargeStart=now;
          this.vx*=0.45;
        }
      } else if(this.pressed('s2')) this.attack('s2',now);

      if(!this.charging){
        if(this.pressed('basic'))this.attack('basic',now);
        if(this.pressed('s1'))this.attack('s1',now);
        if(this.pressed('ult'))this.attack('ult',now);
        if(this.pressed('dodge')&&!this.swordRush)this.dodge(now);
      }
    }
    const wasGrounded=this.onGround, previousX=this.x;
    if(this.swordRush){
      const elapsed=now-this.spriteActionStart;
      if(stunned)this.stopSwordRush(now);
      else if(elapsed>=swordUltimate.start&&elapsed<swordUltimate.dashEnd){
        if(!this.swordRush.moving)dashWind(this,this.facing,.28);
        this.swordRush.moving=true;
        this.vx=this.facing*swordUltimate.speed;
      }else if(elapsed>=swordUltimate.dashEnd)this.vx=0;
    }
    this.vy+=1750*dt;this.x+=this.vx*dt;this.y+=this.vy*dt;this.x=Math.max(10,Math.min(canvas.width-this.w-10,this.x));this.collide();
    if(this.onGround&&!wasGrounded){
      this.landUntil=now+135;
      this.stepDistance=0;
      effects.push({type:'footDust',x:this.x+this.w/2,y:this.y+this.h-5,t:0,life:.23,layer:'back'});
    }else if(this.onGround&&Math.abs(this.vx)>55){
      this.stepDistance=(this.stepDistance+Math.abs(this.x-previousX))%76;
    }else{
      this.stepDistance=0;
    }
    // 공허에 떨어지면 즉사하지 않고 최대 HP의 1/5을 잃은 뒤 다시 위로 튀어 오른다.
    if(this.y>canvas.height+45)this.bounceFromVoid(now);
    this.snapshot();
  }
  bounceFromVoid(now){
    if(this.swordRush)this.stopSwordRush(now);
    const damage=Math.ceil(this.maxHp/5);
    this.hp=Math.max(0,this.hp-damage);
    if(this.hp<=0){
      this.dead=true;
      endGame(other(this));
      return;
    }

    // 화면 하단에서 다시 등장해, 탄도상 최소 화면 높이의 2/3 이상 올라가도록 속도를 준다.
    const gravity=1750;
    const minRise=canvas.height*(2/3);
    const bounceSpeed=Math.sqrt(2*gravity*minRise)*1.08;
    this.y=canvas.height-this.h-6;
    this.vy=-bounceSpeed;
    this.vx*=0.35;
    this.onGround=false;
    this.lock=Math.max(this.lock,now+120);

    effects.push({type:'burst',x:this.x+this.w/2,y:canvas.height-8,color:'#ffffff',t:0,life:.28});
  }
  stopSwordRush(now){
    const target=this.swordRush.target;
    if(target)target.carriedBy=null;
    this.swordRush=null;
    this.spriteActionUntil=now;
  }
  setCooldown(type,now,duration){
    this.cdStart[type]=now;
    this.cd[type]=now+duration;
  }
  releaseArcherCharge(now){
    const count=chargedArrowCount(now-this.chargeStart);
    this.releaseArrowCount=count;
    this.charging=false;this.lock=now+220;this.setCooldown('s2',now,3400);this.ult=Math.min(100,this.ult+6);
    this.spriteAction='release';this.spriteActionStart=now;this.spriteActionUntil=now+340;
    afterPose(this,48,()=>fireMultiShot(this,count));
  }
  collide(){
    this.onGround=false;const oldBottom=this.y+this.h-this.vy/60;
    for(const p of platforms){const[x,y,w,h]=p;if(this.vy>=0&&this.x+this.w>x&&this.x<x+w&&this.y+this.h>=y&&oldBottom<=y+8){this.y=y-this.h;this.vy=0;this.onGround=true;}}
  }
  attack(type,now){
    const base={basic:360,s1:1800,s2:3000,ult:8500}[type]; if(now<this.cd[type])return;if(type==='ult'&&this.ult<100)return;
    if(this.id==='archer'&&(type==='basic'||type==='s1')){
      if(now<this.archerShotReady)return;
      const recovery=type==='basic'?archerBasicWindup+220:archerBurstShots.at(-1)+300;
      this.archerShotStart=now;this.archerShotReady=now+recovery;
    }
    // 법사의 1스킬은 속성 전환이며 짧은 쿨타임
    const cd=this.id==='mage'&&type==='s1'?550
      :this.id==='archer'&&type==='basic'?460:base;
    const rate=type!=='ult'&&this.id==='valkyrie'&&now>=this.awakenedFrom&&now<this.awakenedUntil?awakenedAttackRate:1;
    this.spriteActionRate=rate;
    this.setCooldown(type,now,cd/rate);this.lock=now+(type==='ult'?420:120)/rate;
    this.spriteAction=type;this.spriteActionStart=now;this.spriteActionUntil=now+({basic:265,s1:this.id==='mage'?265:390,s2:340,ult:980}[type])/rate;
    if(this.id==='mage'&&type==='s2'&&this.element===3)this.spriteActionUntil=now+680;
    if(type==='ult')this.ult=0;else if(!(this.id==='mage'&&type==='s1'))this.ult=Math.min(100,this.ult+(type==='basic'?3:6));
    performAttack(this,type,now);
  }
  dodge(now){
    if(now<this.cd.dodge)return;
    const awakened=this.id==='valkyrie'&&now>=this.awakenedFrom&&now<this.awakenedUntil;
    const rate=awakened?awakenedAttackRate:1;
    this.spriteActionRate=rate;
    this.setCooldown('dodge',now,2100/rate);this.lock=now+170/rate;
    this.spriteAction='dodge';this.spriteActionStart=now;this.spriteActionUntil=now+300/rate;
    const dir=this.down('left')?-1:this.down('right')?1:this.facing;
    this.facing=dir;
    if(this.id==='mage'){
      this.dodgeInv=now+250;this.inv=this.dodgeInv;
      effects.push({type:'teleport',x:this.x+23,y:this.y+23,element:this.element,t:0,life:.25});
      this.x=Math.max(10,Math.min(canvas.width-this.w-10,this.x+dir*190));
      effects.push({type:'teleport',x:this.x+23,y:this.y+23,element:this.element,t:0,life:.28});
      return;
    }
    this.dodgeInv=now+300;this.inv=this.dodgeInv;this.vx=dir*(this.id==='valkyrie'?760*rate:690);
    dashWind(this,dir,.25/rate,awakened);
    if(this.id==='valkyrie'){
      const target=other(this);
      afterPose(this,85/rate,()=>{if(distance(this,target)<84){target.hit(awakened?82:45,dir*520,-120,this,{stun:awakened?520:0});}});
    }
  }
  takeRaw(dmg){this.hp=Math.max(0,this.hp-dmg);if(this.hp<=0&&!this.dead){this.dead=true;endGame(other(this));}}
  hit(dmg,kx,ky,src,status={}){
    const now=performance.now();
    // 회피기의 '진짜 무적'과 피격 직후의 짧은 중복피격 방지 시간을 분리한다.
    // 궁수 2스킬 다중사는 한 번에 여러 화살을 쏘는 기술이므로, 각 화살은 피격 무적만 무시하고
    // 회피 무적은 그대로 존중한다. 따라서 실제로 명중한 화살 수만큼 31 데미지가 각각 들어간다.
    if(this.dead||now<this.dodgeInv||(!status.ignoreHurtInv&&now<this.hurtInv))return false;
    const final=Math.round(dmg*(now<this.defDownUntil?1.23:1));
    this.hp=Math.max(0,this.hp-final);this.vx=kx;this.vy=ky;this.lock=now+210;
    this.hurtInv=now+95;this.inv=Math.max(this.dodgeInv,this.hurtInv);
    if(status.burn){this.burnUntil=Math.max(this.burnUntil,now+status.burn);this.nextBurn=now+250;}
    if(status.slow)this.slowUntil=Math.max(this.slowUntil,now+status.slow);
    if(status.stun)this.stunUntil=Math.max(this.stunUntil,now+status.stun);
    if(status.shock){
      this.shockUntil=Math.max(this.shockUntil,now+status.shock);
      this.stunUntil=Math.max(this.stunUntil,this.shockUntil);
    }
    if(status.defDown)this.defDownUntil=Math.max(this.defDownUntil,now+status.defDown);
    this.ult=Math.min(100,this.ult+Math.max(7,final*.04));src.ult=Math.min(100,src.ult+Math.max(5,final*.03));
    effects.push({type:'burst',x:this.x+23,y:this.y+25,color:src.id==='mage'?elementColor(src.element):src.c.accent,t:0,life:.25});
    if(this.hp<=0){this.dead=true;endGame(src);}
    return true;
  }
  draw(now){
    const awakened=this.id==='valkyrie'&&now>=this.awakenedFrom&&now<this.awakenedUntil;
    ctx.save();ctx.globalAlpha=now<this.inv&&Math.floor(now/70)%2===0?.35:1;ctx.translate(this.x+this.w/2,this.y+this.h/2);ctx.scale(this.facing,1);
    if(awakened){ctx.shadowColor='#ffe45c';ctx.shadowBlur=24;}
    if(!drawSpriteCharacter(this,now)){
    ctx.fillStyle=awakened?'#ffd94f':this.c.color;ctx.beginPath();ctx.arc(0,-9,19,0,Math.PI*2);ctx.fill();ctx.fillRect(-15,8,30,24);ctx.shadowBlur=0;
    ctx.fillStyle='#07131b';ctx.fillRect(-9,-15,5,5);
    const handX=26,handY=3;
    const weapon=awakened?'#ffe75e':(this.id==='mage'?elementColor(this.element):this.c.accent);ctx.strokeStyle=weapon;ctx.lineWidth=awakened?8:6;ctx.lineCap='round';
    if(this.id==='swordsman'){ctx.beginPath();ctx.moveTo(handX,handY);ctx.lineTo(53,-27);ctx.stroke();}
    else if(this.id==='archer'){ctx.beginPath();ctx.arc(29,handY,18,-1.3,1.3);ctx.stroke();ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(34,-14);ctx.lineTo(34,20);ctx.stroke();ctx.beginPath();ctx.moveTo(handX,handY);ctx.lineTo(46,handY);ctx.stroke();}
    else if(this.id==='valkyrie'){ctx.beginPath();ctx.moveTo(handX,handY);ctx.lineTo(53,handY);ctx.stroke();ctx.fillStyle=weapon;ctx.beginPath();ctx.moveTo(50,-13);ctx.lineTo(66,2);ctx.lineTo(50,17);ctx.closePath();ctx.fill();}
    else{ctx.beginPath();ctx.moveTo(handX,handY);ctx.lineTo(43,-8);ctx.stroke();ctx.fillStyle=weapon;ctx.beginPath();ctx.arc(45,-9,9,0,Math.PI*2);ctx.fill();}
    ctx.fillStyle=awakened?'#ffd94f':'#fff8eb';ctx.beginPath();ctx.arc(handX,handY,4,0,Math.PI*2);ctx.fill();
    }
    ctx.restore();
    drawMageDebuffs(this,now);
    if(this.id==='archer'&&this.charging){
      const count=chargedArrowCount(now-this.chargeStart);
      const label=`장전 ${count}/8`;
      ctx.font='bold 12px "Noto Sans KR",Arial,sans-serif';ctx.textAlign='center';
      const labelWidth=ctx.measureText(label).width+12,labelX=this.x+this.w/2-labelWidth/2,labelY=this.y-76;
      ctx.fillStyle='rgba(7,19,27,.9)';roundRect(labelX,labelY,labelWidth,19,6);ctx.fill();
      ctx.fillStyle='#dfff62';ctx.fillText(label,this.x+this.w/2,labelY+13);
    }
    ctx.font='bold 16px Arial';ctx.textAlign='center';ctx.fillStyle=this.player===1?'#e40000':'#1537e6';ctx.fillText(`${this.player}P`,this.x+this.w/2,this.y-42);
    if(this.id==='mage'){ctx.font='bold 11px Arial';ctx.fillStyle=elementColor(this.element);ctx.fillText(['불','얼음','전기','땅'][this.element],this.x+23,this.y-59);}
    if(awakened){ctx.font='bold 11px Arial';ctx.fillStyle='#ffe45c';ctx.fillText('강림',this.x+23,this.y-59);}
  }
}

function other(u){return u===fighters[0]?fighters[1]:fighters[0]}
function distance(a,b){return Math.hypot((a.x+a.w/2)-(b.x+b.w/2),(a.y+a.h/2)-(b.y+b.h/2))}
function elementColor(e){return ['#ff6a3d','#70d8ff','#ffe655','#a9784d'][e]}

function afterPose(fighter,delay,callback){
  setTimeout(()=>{
    if(running&&!fighter.dead&&fighters.includes(fighter))callback();
  },delay);
}

function dashWind(fighter,dir,life,big=false){
  effects.push({type:'dashWind',owner:fighter,dir,big,t:0,life,layer:'back'});
}

function performAttack(u,type,now){const t=other(u),d=u.facing;
  if(u.id==='swordsman'){
    if(type==='basic')afterPose(u,72,()=>{effects.push({type:'diagSlash',x:u.x+u.w/2+d*45,y:u.y+20,color:'#fff',t:0,life:.2,dir:d});melee(u,t,64,76,58,70,420,-150);});
    if(type==='s1'){u.vx=d*760;dashWind(u,d,.23);setTimeout(()=>{if(running&&fighters.includes(u)&&fighters.includes(t)){effects.push({type:'swordCSlash',x:u.x+u.w/2+d*67,y:u.y+25,color:'#fff',t:0,life:.22,dir:d});melee(u,t,82,96,45,130,650,-180);}},145);}
    if(type==='s2'){
      // X자 베기는 캐릭터 바로 앞보다 한 걸음 더 먼 지점을 베도록 판정을 전방으로 이동.
      for(const [delay,stroke,damage,kx,ky] of [[72,1,58,300,-90],[222,-1,72,430,-190]]){
        afterPose(u,delay,()=>{
          effects.push({type:'diagSlash',x:u.x+u.w/2+d*92,y:u.y+25,color:'#fff',t:0,life:.24,dir:d*stroke});
          melee(u,t,104,74,72,damage,kx,ky);
        });
      }
    }
    if(type==='ult'){
      flash('#eefcff');
      u.swordRush={target:null,moving:false};
      u.vx=0;
      u.lock=u.spriteActionUntil=now+swordUltimate.end;
    }
  }else if(u.id==='archer'){
    if(type==='basic')afterPose(u,archerBasicWindup,()=>arrowShot(u,62,900,0));
    if(type==='s1')archerBurstShots.forEach((delay,i)=>{
      afterPose(u,delay,()=>arrowShot(u,47,980,(i-1)*.025,i<2?110:260,i<2?-30:-70,d));
    });
    if(type==='ult'){flash('#c9ff52');afterPose(u,205,()=>effects.push({type:'bowVolley',x:u.x+23,y:u.y,color:'#ffeabb',t:0,life:.45}));const rainCount=56;for(let i=0;i<rainCount;i++){setTimeout(()=>{if(!running||!fighters.includes(u)||!fighters.includes(t))return;projectiles.push({kind:'arrow',rain:true,piercesTerrain:true,x:20+(i%(rainCount/2))*(1160/((rainCount/2)-1))+((Math.floor(i/(rainCount/2))%2)*10),y:-30-Math.random()*180,vx:(Math.random()-.5)*35,vy:720+Math.random()*170,w:5,h:26,color:'#eaffc9',owner:u,target:t,dmg:41,kx:(Math.random()-.5)*220,ky:140,life:2.0});},520+i*18);}}
  }else if(u.id==='valkyrie'){
    const aw=now>=u.awakenedFrom&&now<u.awakenedUntil;
    const rate=u.spriteActionRate;
    if(type==='basic')afterPose(u,72/rate,()=>{effects.push({type:'axeArc',x:u.x+u.w/2+d*46,y:u.y+20,color:aw?'#ffe24c':'#f2f6ff',t:0,life:aw?.3:.22,dir:d,big:aw});melee(u,t,70,82,64,aw?115:76,aw?520:410,aw?-230:-160);});
    if(type==='s1'){u.vx=d*(aw?890:760)*rate;dashWind(u,d,.25/rate,aw);afterPose(u,170/rate,()=>{u.vx*=.2;effects.push({type:'slam',x:u.x+u.w/2+d*28,y:u.y+u.h,big:aw,color:aw?'#ffe24c':'#e9edf5',t:0,life:.34});melee(u,t,68,92,90,aw?190:125,aw?700:580,aw?-320:-230);});}
    if(type==='s2'){
      // 기존보다 살짝 더 오래 유지되고, 공격/시각 반경도 조금 넓어진다.
      // 도끼 돌리기 지속시간을 더 늘렸다. 타격 간격이 지나치게 벌어지지 않도록
      // 지속시간 증가 비율에 맞춰 타격 횟수도 함께 조정한다.
      const dur=aw?1850:1250;
      u.lock=now+dur;
      u.spinningUntil=now+dur;
      u.spinAwakened=aw;
      const hits=aw?10:5;
      // 기본 타원은 50% 투명도. 타원 둘레의 정확히 20% 길이를 차지하는
      // 밝은 곡선이 시계 방향으로 빠르게 돌며, 윗부분/아랫부분은 각각
      // 캐릭터 뒤/앞 레이어에 그려져 입체적으로 몸을 감싸는 것처럼 보인다.
      effects.push({type:'axeSpinHalf',owner:u,half:'top',layer:'back',startedAt:now,color:aw?'#ffe24c':'#f6eedc',t:0,life:dur/1000,r:aw?111:92,big:aw});
      effects.push({type:'axeSpinHalf',owner:u,half:'bottom',layer:'front',startedAt:now,color:aw?'#ffe24c':'#f6eedc',t:0,life:dur/1000,r:aw?111:92,big:aw});
      const spinEnd=u.spinningUntil;
      for(let i=0;i<hits;i++)afterPose(u,i*(dur/hits),()=>{
        if(u.spinningUntil===spinEnd)radial(u,t,aw?107:88,aw?48:35,250,-100);
      });
    }
    if(type==='ult'){u.awakenedFrom=now+420;u.awakenedUntil=u.awakenedFrom+10500;u.lock=now+900;effects.push({type:'goddess',owner:u,color:'#ffe86a',t:0,life:1.05});afterPose(u,420,()=>effects.push({type:'blessing',x:u.x+23,y:u.y+25,color:'#ffe86a',t:0,life:.65}));}
  }else if(u.id==='mage'){
    if(type==='basic'){const element=u.element;afterPose(u,60,()=>magicShot(u,48,720,element));}
    if(type==='s1'){u.element=(u.element+1)%4;effects.push({type:'elementSwitch',x:u.x+23,y:u.y+20,element:u.element,color:elementColor(u.element),t:0,life:.45});u.lock=now+100;}
    if(type==='s2'){
      const element=u.element;
      if(element===2)castLightningOrb(u,t,d,now);
      else afterPose(u,75,()=>elementSpell(u,t,element));
    }
    if(type==='ult'){flash('#f3f2ff');const cols=['#ff6a3d','#70d8ff','#ffe655','#a9784d'];for(let i=0;i<16;i++)setTimeout(()=>{if(!running||!fighters.includes(u)||!fighters.includes(t))return;const e=i%4;projectiles.push({kind:'orb',piercesTerrain:true,element:e,x:u.x+23,y:u.y+18,vx:u.facing*(420+Math.random()*250),vy:(Math.random()-.5)*520,r:10,color:cols[e],owner:u,target:t,dmg:44,kx:u.facing*260,ky:-180,life:1.7,status:elementStatus(e)});},110+i*55);effects.push({type:'elementStorm',x:u.x+23,y:u.y+20,color:'#ffffff',t:0,life:1.25});}
  }
}

function swordTipConnects(u,t,previousU,previousT){
  const oldDx=(previousT.x-previousU.x)*u.facing;
  const dx=(t.x-u.x)*u.facing;
  const oldDy=previousT.y-previousU.y;
  const dy=t.y-u.y;
  let enter=0,exit=1;
  for(const [from,to,min,max] of [[oldDx,dx,8,swordUltimate.reach+t.w/2+10],[oldDy,dy,-38,38]]){
    if(from===to){
      if(from<min||from>max)return false;
      continue;
    }
    const a=(min-from)/(to-from),b=(max-from)/(to-from);
    enter=Math.max(enter,Math.min(a,b));
    exit=Math.min(exit,Math.max(a,b));
  }
  return enter<=exit;
}

function updateSwordRush(u,t,previousU,previousT,now){
  const rush=u.swordRush;
  if(!rush)return;
  if(u.dead||u.carriedBy||now<u.stunUntil){u.stopSwordRush(now);return;}
  const elapsed=now-u.spriteActionStart;
  if(!rush.target&&rush.moving&&elapsed<swordUltimate.dashEnd
    &&swordTipConnects(u,t,previousU,previousT)&&t.hit(145,0,0,u,{ignoreHurtInv:true})&&!t.dead){
    if(t.swordRush)t.stopSwordRush(now);
    t.carriedBy=u;
    t.charging=false;
    t.spinningUntil=0;
    t.spriteActionUntil=now;
    rush.target=t;
    effects.push({type:'thrust',x:t.x+t.w/2,y:t.y+22,color:'#fff',t:0,life:.18,dir:u.facing});
  }
  if(rush.target&&!rush.target.dead){
    const target=rush.target;
    target.x=Math.max(10,Math.min(canvas.width-target.w-10,u.x+u.facing*54));
    target.y=u.y-6;
    target.vx=target.vy=0;
    target.onGround=false;
  }
  if(elapsed>=swordUltimate.slash){
    effects.push({type:'upslash',x:u.x+u.w/2+u.facing*55,y:u.y+5,color:'#d8f7ff',t:0,life:.3,dir:u.facing});
    if(rush.target){
      rush.target.carriedBy=null;
      rush.target.hit(210,u.facing*520,-650,u,{ignoreHurtInv:true});
    }
    u.swordRush=null;
  }
}

function melee(u,t,off,w,h,dmg,kx,ky){
  const forward=((t.x+t.w/2)-(u.x+u.w/2))*u.facing;
  const height=Math.abs((t.y+t.h/2)-(u.y+u.h/2));
  if(forward>Math.max(off-w-12,-24)&&forward<off+w+12&&height<h+8){
    t.hit(dmg,u.facing*kx,ky,u);
  }
}
function radial(u,t,r,dmg,kx,ky){const dx=(t.x+t.w/2)-(u.x+u.w/2),dy=(t.y+t.h/2)-(u.y+u.h/2);if(Math.hypot(dx,dy)<r)t.hit(dmg,Math.sign(dx||1)*kx,ky,u);}
function arrowShot(u,dmg,speed,angle=0,kx=260,ky=-70,dir=u.facing){
  projectiles.push({kind:'arrow',x:u.x+u.w/2+dir*35,y:u.y+20,vx:dir*speed,
    vy:Math.sin(angle)*speed,w:22,h:5,color:'#f4f1df',owner:u,target:other(u),dmg,kx:dir*kx,ky,life:1.8});
}
function fireMultiShot(u,count){for(let i=0;i<count;i++){const spread=(i-(count-1)/2)*.035;projectiles.push({kind:'arrow',x:u.x+u.w/2+u.facing*35,y:u.y+20+i*.7,vx:u.facing*(840-Math.abs(spread)*300),vy:spread*800,w:22,h:5,color:'#f5ffe3',owner:u,target:other(u),dmg:31,kx:u.facing*180,ky:-55,life:1.8,status:{ignoreHurtInv:true}});}effects.push({type:'multiShot',x:u.x+23+u.facing*40,y:u.y+20,color:'#c9ff52',t:0,life:.35,dir:u.facing});}
function magicShot(u,dmg,speed,e){projectiles.push({kind:'mageBasic',element:e,x:u.x+23+u.facing*34,y:u.y+19,vx:u.facing*speed,vy:0,r:9,color:elementColor(e),owner:u,target:other(u),dmg,kx:u.facing*230,ky:-95,life:1.8,status:elementStatus(e)});}
function elementStatus(e){return e===0?{burn:2200}:e===1?{slow:1800}:e===2?{shock:330}:{defDown:2600};}
function castLightningOrb(u,t,dir,now){
  u.lock=now+lightningOrb.windup;
  const cue={type:'lightningCharge',owner:u,dir,t:0,life:lightningOrb.windup/1000};
  effects.push(cue);
  afterPose(u,lightningOrb.windup,()=>{
    cue.life=0;
    if(u.spriteAction!=='s2'||u.spriteActionStart!==now||u.carriedBy||performance.now()<u.stunUntil)return;
    projectiles.push({kind:'lightningOrb',x:u.x+u.w/2+dir*34,y:u.y+19,
      vx:dir*lightningOrb.speed,vy:0,w:24,h:8,color:elementColor(2),owner:u,target:t,
      dmg:90,kx:dir*220,ky:0,life:(canvas.width+100)/lightningOrb.speed,status:{shock:420}});
  });
}
function elementSpell(u,t,e){
  if(e===0){projectiles.push({kind:'fireball',x:u.x+23+u.facing*35,y:u.y+22,vx:u.facing*560,vy:0,r:18,color:'#ff6335',owner:u,target:t,dmg:92,kx:u.facing*390,ky:-160,life:1.8,status:{burn:3000},explode:90});}
  if(e===1){for(let i=-1;i<=1;i++)projectiles.push({kind:'ice',x:u.x+23+u.facing*30,y:u.y+20+i*10,vx:u.facing*(600-Math.abs(i)*60),vy:i*55,w:25,h:8,color:'#78dcff',owner:u,target:t,dmg:38,kx:u.facing*220,ky:-80,life:1.7,status:{slow:2800}});}

  if(e===3){
    const targetX=t.x+t.w/2;
    const ground=findGroundBelow(t,targetX);
    if(!ground)return;
    const [left,groundY,width]=ground;
    effects.push({type:'earthWarning',x:targetX,y:groundY,color:'#ff2f2f',t:0,life:.52,r:72});
    afterPose(u,520,()=>{
      effects.push({type:'earthSpike',x:targetX,y:groundY,color:'#a9784d',t:0,life:.48});
      const tx=t.x+t.w/2,foot=t.y+t.h;
      const standingOnMarkedPlatform=t.onGround&&Math.abs(foot-groundY)<10
        &&t.x+t.w>left&&t.x<left+width;
      if(standingOnMarkedPlatform&&Math.abs(tx-targetX)<90){
        t.hit(125,Math.sign(tx-u.x||u.facing)*420,-420,u,{defDown:3800});
      }
    });
  }
}
function findGroundBelow(target,x){
  const foot=target.y+target.h;
  let best=null;
  for(const platform of platforms){
    const [left,top,width]=platform;
    if(x>=left-8&&x<=left+width+8&&top>=foot-10&&(!best||top<best[1]))best=platform;
  }
  return best;
}
function flash(color){effects.push({type:'flash',color,t:0,life:.18});}

function clearMatchInput(){
  for(const code of blocked)keys[code]=false;
  jumpPresses.clear();
}
function startGame(){
  ruinStars.length=0;
  nextRuinStarAt=null;
  cancelAnimationFrame(matchFrame);
  clearMatchInput();
  titleScreen.classList.remove('active');titleScreen.hidden=true;
  selectScreen.classList.remove('active');selectScreen.hidden=true;gameScreen.hidden=false;gameScreen.classList.add('active');resultPanel.classList.add('hidden');winner=null;
  platforms=(bossRoomActive?bossPlatforms:maps[selection.map]).map(x=>[...x]);projectiles=[];effects=[];running=true;last=performance.now();
  if(bossRoomActive){
    fighters=bossFighters.map(({id,cpu},index)=>{
      const fighter=new Fighter(index+1,id,index===0?300:860,cpu);
      fighter.y=bossPlatforms.at(-1)[1]-fighter.h;
      return fighter;
    });
  }else{
    fighters=[new Fighter(1,selection.p1,300,selection.cpu.p1),new Fighter(2,selection.p2,860,selection.cpu.p2)];
  }
  document.getElementById('matchTitle').innerHTML=bossRoomActive?'보스룸':'MASH<br><small>COMBAT</small>';
  for(const fighter of fighters)refreshFighterHud(fighter);
  if(bossRoomActive)syncBossTools();
  updateHud(last);
  roundText.classList.remove('hidden');roundText.style.animation='none';void roundText.offsetWidth;roundText.style.animation='fight .8s forwards';setTimeout(()=>roundText.classList.add('hidden'),820);matchFrame=requestAnimationFrame(loop);
}
function refreshFighterHud(fighter){
  document.getElementById('p'+fighter.player+'Name').textContent=fighter.c.name+(fighter.cpu?' · CPU':'');
  buildSkillHud(fighter);
}
function endGame(w){if(!running)return;running=false;winner=w;document.getElementById('winnerText').textContent=`${w.player}P WIN!`;document.getElementById('winnerText').style.color=w.c.accent;document.getElementById('winnerSub').textContent=`${w.c.name} 승리`;resultPanel.classList.remove('hidden');if(bossRoomActive)syncBossTools();}
function loop(now){
  if(!running){draw(now);updateHud(now);return;}
  const dt=Math.min(.025,(now-last)/1000);
  last=now;
  const previous=fighters.map(({x,y})=>({x,y}));
  for(const f of fighters)if(f.cpu)f.cpuInput=f.cpu.update(f,other(f),now);
  fighters.forEach(f=>f.update(dt,now));
  jumpPresses.clear();
  if(running)fighters.forEach((f,i)=>{
    if(running)updateSwordRush(f,fighters[1-i],previous[i],previous[1-i],now);
  });
  if(running)updateProjectiles(dt);
  effects.forEach(e=>e.t+=dt);
  effects=effects.filter(e=>e.t<e.life);
  draw(now);updateHud(now);matchFrame=requestAnimationFrame(loop);
}

// First contact along a segment. Infinity means the segment missed.
function segmentBox(x,y,dx,dy,left,top,right,bottom){
  let enter=0,exit=1;
  for(const [start,delta,min,max] of [[x,dx,left,right],[y,dy,top,bottom]]){
    if(delta===0){
      if(start<min||start>max)return Infinity;
      continue;
    }
    const a=(min-start)/delta,b=(max-start)/delta;
    enter=Math.max(enter,Math.min(a,b));
    exit=Math.min(exit,Math.max(a,b));
    if(enter>exit)return Infinity;
  }
  return enter;
}
function segmentCircle(x,y,dx,dy,cx,cy,r){
  const rx=x-cx,ry=y-cy,c=rx*rx+ry*ry-r*r;
  if(c<=0)return 0;
  const a=dx*dx+dy*dy,b=rx*dx+ry*dy;
  const discriminant=b*b-a*c;
  if(!a||discriminant<0)return Infinity;
  const t=(-b-Math.sqrt(discriminant))/a;
  return t>=0&&t<=1?t:Infinity;
}
function terrainContact(x,y,dx,dy,r=0){
  let first=Infinity;
  for(const [left,top,w,h] of platforms){
    const right=left+w,bottom=top+h;
    if(!r){
      first=Math.min(first,segmentBox(x,y,dx,dy,left,top,right,bottom));
      continue;
    }
    // A true circular sweep uses flat edges and round corners.
    first=Math.min(first,
      segmentBox(x,y,dx,dy,left-r,top,right+r,bottom),
      segmentBox(x,y,dx,dy,left,top-r,right,bottom+r));
    for(const cx of [left,right]){
      for(const cy of [top,bottom])first=Math.min(first,segmentCircle(x,y,dx,dy,cx,cy,r));
    }
  }
  return first;
}
function arrowArtWidth(p){return p.h>p.w?91:107;}
function projectileImpact(p,dt){
  const dx=p.vx*dt,dy=p.vy*dt;
  const arrow=p.kind==='arrow';
  const speed=Math.hypot(p.vx,p.vy)||1;
  // Row 15's visible arrow point is 23 atlas pixels ahead of its center.
  const tip=arrow?arrowArtWidth(p)*23/224:0;
  const tx=p.vx/speed*tip,ty=p.vy/speed*tip;
  const terrainRadius=arrow?0:p.kind==='fireball'?7:p.kind==='lightningOrb'?5:4;
  if(!p.spawnChecked){
    p.spawnChecked=true;
    // A shot drawn in front of the fighter cannot spawn across a platform edge.
    if(p.owner&&!p.rain&&!p.piercesTerrain){
      const sx=p.owner.x+p.owner.w/2;
      const start=terrainContact(sx,p.y,p.x+tx-sx,ty,terrainRadius);
      if(start!==Infinity){
        return {x:sx+(p.x+tx-sx)*start,y:p.y+ty*start,target:false};
      }
    }
  }
  const terrain=p.piercesTerrain?Infinity:terrainContact(p.x+tx,p.y+ty,dx,dy,terrainRadius);
  const t=p.target;
  const hw=(p.r??p.w/2)+(p.r?4:3),hh=(p.r??p.h/2)+4;
  const target=t&&!t.dead
    ?segmentBox(p.x,p.y,dx,dy,t.x-hw,t.y-hh,t.x+t.w+hw,t.y+t.h+hh)
    :Infinity;
  const first=Math.min(terrain,target);
  if(first===Infinity)return null;
  const hitsFighter=target<terrain;
  return {x:p.x+dx*first+(hitsFighter?0:tx),y:p.y+dy*first+(hitsFighter?0:ty),target:hitsFighter};
}
function updateProjectiles(dt){
  for(const p of projectiles){
    const travel=Math.min(dt,p.life);
    const impact=projectileImpact(p,travel);
    if(impact){
      const {x,y,target}=impact;
      if(target)p.target.hit(p.dmg,p.kx,p.ky,p.owner,p.status||{});
      effects.push({type:'burst',x,y,color:p.color,t:0,life:.2});
      if(p.explode)radialPoint(x,y,p.owner,p.target,p.explode,55);
      p.life=0;
    }else{
      p.x+=p.vx*travel;
      p.y+=p.vy*travel;
      p.life-=dt;
    }
  }
  projectiles=projectiles.filter(p=>p.life>0&&p.x>-100&&p.x<1300&&p.y>-250&&p.y<760);
}
function radialPoint(x,y,u,t,r,dmg){
  const dx=t.x+t.w/2-x,dy=t.y+t.h/2-y;
  if(!t.dead&&Math.hypot(dx,dy)<r+8&&terrainContact(x,y,dx,dy)===Infinity){
    t.hit(dmg,Math.sign(dx||1)*320,-240,u);
  }
  effects.push({type:'ring',x,y,color:u.id==='mage'?elementColor(u.element):u.c.accent,t:0,life:.25,r});
}

function draw(now){drawBackground(now);drawPlatforms();drawProjectiles();drawEffects('back',now);fighters.forEach(f=>f.draw(now));drawEffects('front',now);}
function drawSpellArt(row,frame,x,y,width,height){
  if(!spellArt.complete||!spellArt.naturalWidth)return;
  ctx.drawImage(spellArt,frame*192,row*120,192,120,x,y,width,height);
}

function drawCombatArt(row,frame,x,y,width,height){
  if(!combatArt.complete||!combatArt.naturalWidth)return;
  ctx.drawImage(combatArt,frame*224,row*160,224,160,x-width/2,y-height/2,width,height);
}
function drawLightningOrb(frame){
  const flicker=frame*Math.PI/3;
  ctx.lineJoin="round";ctx.lineCap="round";
  ctx.beginPath();ctx.arc(0,0,13,0,Math.PI*2);
  ctx.fillStyle="#d19028";ctx.fill();
  ctx.strokeStyle="#392936";ctx.lineWidth=2.5;ctx.stroke();
  ctx.beginPath();ctx.arc(-2,-2,10,0,Math.PI*2);
  ctx.fillStyle="#ffdb54";ctx.fill();
  ctx.beginPath();ctx.arc(-3,-3,6.5,0,Math.PI*2);
  ctx.fillStyle="#fff6c7";ctx.fill();
  ctx.beginPath();
  for(let i=0;i<3;i++){
    const angle=flicker+i*Math.PI*2/3;
    const x=(radius,offset)=>Math.cos(angle+offset)*radius;
    const y=(radius,offset)=>Math.sin(angle+offset)*radius;
    ctx.moveTo(x(10,-.4),y(10,-.4));
    ctx.lineTo(x(16,-.12),y(16,-.12));
    ctx.lineTo(x(13,.28),y(13,.28));
    ctx.lineTo(x(19,.52),y(19,.52));
  }
  ctx.strokeStyle="#392936";ctx.lineWidth=3.4;ctx.stroke();
  ctx.strokeStyle="#ffdf65";ctx.lineWidth=2;ctx.stroke();
  ctx.beginPath();ctx.moveTo(-25,-4);ctx.lineTo(-19,-5);
  ctx.moveTo(-22,5);ctx.lineTo(-17,4);
  ctx.strokeStyle="#ffdf65";ctx.lineWidth=1.6;ctx.stroke();
}
function drawMageDebuffs(f,now){
  const burning=now<f.burnUntil,chilled=now<f.slowUntil;
  const shocked=now<f.shockUntil,exposed=now<f.defDownUntil;
  if(f.dead||!(burning||chilled||shocked||exposed))return;
  const x=f.x+f.w/2,y=f.y+f.h;
  const phase=now/160;
  ctx.save();ctx.translate(x,y);ctx.lineJoin="round";ctx.lineCap="round";
  if(burning){
    for(const [offset,phaseOffset] of [[-23,0],[18,2]]){
      const frame=Math.floor(phase+phaseOffset)%6;
      const lift=Math.sin(phase+phaseOffset)*4;
      ctx.save();ctx.translate(offset,-11+lift);ctx.rotate(-Math.PI/2);
      drawCombatArt(18,frame,0,0,37,29);ctx.restore();
    }
  }
  if(chilled){
    ctx.beginPath();
    for(const [dx,dy] of [[-24,-12],[24,-17],[-12,-4]]){
      ctx.moveTo(dx,dy-7);ctx.lineTo(dx+4,dy);ctx.lineTo(dx,dy+5);
      ctx.lineTo(dx-4,dy);ctx.closePath();
    }
    ctx.fillStyle="#b9eeff";ctx.fill();
    ctx.strokeStyle="#3c6692";ctx.lineWidth=1.5;ctx.stroke();
  }
  if(shocked){
    const shift=(Math.floor(now/65)%2)*4;
    ctx.beginPath();
    ctx.moveTo(-29,-37+shift);ctx.lineTo(-20,-42);ctx.lineTo(-22,-31);ctx.lineTo(-12,-35+shift);
    ctx.moveTo(20,-26-shift);ctx.lineTo(28,-32);ctx.lineTo(25,-21);ctx.lineTo(34,-24-shift);
    ctx.strokeStyle="#45304e";ctx.lineWidth=4;ctx.stroke();
    ctx.strokeStyle="#ffe46a";ctx.lineWidth=2;ctx.stroke();
  }
  if(exposed){
    ctx.beginPath();ctx.moveTo(-11,4);ctx.lineTo(-6,1);ctx.lineTo(-3,4);
    ctx.lineTo(1,0);ctx.lineTo(4,4);ctx.lineTo(11,2);
    ctx.strokeStyle="#55382e";ctx.lineWidth=4;ctx.stroke();
    ctx.strokeStyle="#e2ad79";ctx.lineWidth=2;ctx.stroke();
  }
  ctx.restore();
}
function drawProjectiles(){
  for(const p of projectiles){
    ctx.save();
    ctx.translate(p.x,p.y);
    ctx.rotate(Math.atan2(p.vy,p.vx));
    const frame=Math.max(0,Math.floor((2-p.life)*19))%6;
    if(p.kind==='arrow'){
      drawCombatArt(15,0,0,0,arrowArtWidth(p),78);
    }else if(p.kind==='lightningOrb'){
      drawLightningOrb(frame);
    }else if(p.kind==='fireball'){
      drawSpellArt(0,frame,-75,-35,96,70);
    }else if(p.kind==='ice'){
      drawSpellArt(1,frame,-42,-22,66,44);
    }else{
      const scale=p.kind==='orb'?1.15:1;
      drawCombatArt(18+p.element,frame,-5,0,112*scale,80*scale);
    }
    ctx.restore();
  }
}
const skyClouds=[
  [30,110,1],[260,166,.64],[550,87,.82],[820,127,1.1],[1070,70,.72]
];
function ruinStarY(x,offset){
  return 1+offset-x+.12*x*(1-x);
}

function makeRuinStar(start){
  const offset=(Math.random()-.5)*1.9;
  // Solve the shared parabola at the horizontal edges, then clip to the vertical edges.
  const xAtY=y=>{
    if(y>=ruinStarY(-.02,offset)) return -.02;
    if(y<=ruinStarY(1.02,offset)) return 1.02;
    const height=1+offset-y;
    return 2*height/(.88+Math.sqrt(.88**2+.48*height));
  };
  const entryX=xAtY(1.02);
  const exitX=xAtY(-.02);
  return {
    start,offset,entryX,exitX,
    duration:(exitX-entryX)*145,
    radius:1.1+Math.random()*.9
  };
}
const ruinStars=[];
let nextRuinStarAt=null;

function updateRuinStars(seconds){
  if(nextRuinStarAt===null){
    for(let i=0;i<26;i++){
      const star=makeRuinStar(seconds);
      star.start-=star.duration*(.12+(i+Math.random())*.76/26);
      ruinStars.push(star);
    }
    nextRuinStarAt=seconds+2+Math.random()*4;
  }
  for(let i=ruinStars.length-1;i>=0;i--){
    const star=ruinStars[i];
    if(seconds>=star.start+star.duration)ruinStars.splice(i,1);
  }
  if(seconds>=nextRuinStarAt){
    ruinStars.push(makeRuinStar(seconds));
    nextRuinStarAt=seconds+2+Math.random()*4;
  }
}

let ruinMeteor;

function drawRuinMeteor(seconds){
  if(!ruinMeteor||seconds>=ruinMeteor.start+2.8){
    ruinMeteor={
      start:seconds+9+Math.random()*14,
      x:Math.random()*390-55,
      y:-55
    };
  }
  const progress=(seconds-ruinMeteor.start)/2.8;
  if(progress<0) return;

  const x=ruinMeteor.x+1320*progress;
  const y=ruinMeteor.y+830*progress;
  const tailX=x-48;
  const tailY=y-30;
  const tail=ctx.createLinearGradient(tailX,tailY,x,y);
  tail.addColorStop(0,'rgba(218,205,255,0)');
  tail.addColorStop(1,'#e8d9ff');
  ctx.fillStyle=tail;
  ctx.beginPath();
  ctx.moveTo(tailX,tailY);
  ctx.lineTo(x+1.6,y-2.5);
  ctx.lineTo(x-1.6,y+2.5);
  ctx.fill();

  ctx.fillStyle='#fff3e7';
  ctx.beginPath();
  ctx.arc(x,y,3,0,Math.PI*2);
  ctx.fill();
}

function drawBackground(now){
  const isGarden=(bossRoomActive||selection.map===0);
  const gradient=ctx.createLinearGradient(0,0,0,650);
  gradient.addColorStop(0,isGarden?'#baf8fb':'#9c83c9');
  gradient.addColorStop(1,isGarden?'#48c4cf':'#46345f');
  ctx.fillStyle=gradient;
  ctx.fillRect(0,0,1200,650);

  const seconds=now/1000;
  if(isGarden){
    ctx.fillStyle='#91d9dd';
    ctx.beginPath();
    ctx.moveTo(0,422);
    ctx.quadraticCurveTo(73,358,144,266);
    ctx.quadraticCurveTo(172,234,201,265);
    ctx.quadraticCurveTo(259,328,329,365);
    ctx.quadraticCurveTo(414,298,490,246);
    ctx.quadraticCurveTo(522,223,556,261);
    ctx.quadraticCurveTo(680,394,761,394);
    ctx.quadraticCurveTo(836,333,931,225);
    ctx.quadraticCurveTo(960,197,991,226);
    ctx.quadraticCurveTo(1111,354,1200,382);
    ctx.lineTo(1200,650);
    ctx.lineTo(0,650);
    ctx.fill();

    ctx.fillStyle='#71c8cc';
    ctx.beginPath();
    ctx.moveTo(0,475);
    ctx.quadraticCurveTo(108,435,194,390);
    ctx.quadraticCurveTo(236,365,283,397);
    ctx.quadraticCurveTo(416,492,520,492);
    ctx.quadraticCurveTo(624,463,717,385);
    ctx.quadraticCurveTo(752,355,790,381);
    ctx.quadraticCurveTo(905,462,984,478);
    ctx.quadraticCurveTo(1079,445,1200,405);
    ctx.lineTo(1200,650);
    ctx.lineTo(0,650);
    ctx.fill();

    ctx.fillStyle='#edfdfd';
    for(const [offset,y,scale] of skyClouds){
      const x=(offset+seconds*10)%1460-130;
      ctx.beginPath();
      ctx.ellipse(x,y+7*scale,79*scale,17*scale,0,0,Math.PI*2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(x-26*scale,y,29*scale,18*scale,0,0,Math.PI*2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(x+9*scale,y-9*scale,36*scale,25*scale,0,0,Math.PI*2);
      ctx.fill();
    }
    return;
  }

  ctx.fillStyle='#fff';
  updateRuinStars(seconds);
  for(const star of ruinStars){
    const progress=(seconds-star.start)/star.duration;
    const x=star.entryX+(star.exitX-star.entryX)*progress;
    ctx.beginPath();
    ctx.arc(x*1200,ruinStarY(x,star.offset)*650,star.radius,0,Math.PI*2);
    ctx.fill();
  }

  drawRuinMeteor(seconds);

  for(const x of [92,1108]){
    ctx.fillStyle='#7c758b';
    ctx.fillRect(x-29,105,58,475);
    ctx.fillStyle='#938da0';
    ctx.fillRect(x-29,105,13,475);
    ctx.fillStyle='#6e657f';
    for(const groove of [-9,6,21]) ctx.fillRect(x+groove,116,4,452);
    ctx.fillStyle='#9791a3';
    ctx.fillRect(x-45,76,90,13);
    ctx.fillRect(x-37,89,74,19);
    ctx.fillRect(x-36,572,72,16);
    ctx.fillStyle='#80788f';
    ctx.fillRect(x-47,588,94,19);
    ctx.fillRect(x-54,607,108,43);
  }
}
function drawPlatforms(){
  const surfaceColor=(bossRoomActive||selection.map===0)?'#268b16':'#604b86';
  for(const [x,y,w,h] of platforms){
    roundRect(x,y,w,h,Math.min(10,w/2,h/2));
    ctx.fillStyle='#f3f3ef';
    ctx.fill();

    ctx.save();
    ctx.clip();
    ctx.fillStyle=surfaceColor;
    ctx.fillRect(x,y,w,h-10);
    ctx.restore();

    ctx.strokeStyle='#203337';
    ctx.lineWidth=2;
    ctx.stroke();
  }
}
function roundRect(x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();}


const effectSprites={
  diagSlash:[0,138,108],swordCSlash:[1,169,138],thrust:[2,179,85],upslash:[3,153,136],
  multiShot:[16,176,118],bowVolley:[17,143,164],burst:[22,106,93],
  footDust:[14,83,45],teleport:[24,95,89],blessing:[26,141,121],
  elementStorm:[27,260,227]
};

function drawGoddess(e,frame){
  if(!goddessArt.complete||!goddessArt.naturalWidth)return;
  const descent=Math.max(0,1-e.t/.36);
  const ascent=Math.max(0,(e.t-.56)/.49);
  const height=190*descent*descent+270*ascent*ascent;
  const fighter=e.owner;
  ctx.globalAlpha=.66*Math.min(1,e.t/.14,Math.max(0,(e.life-e.t)/.19));
  ctx.drawImage(goddessArt,frame*224,0,224,184,
    fighter.x+fighter.w/2-112,fighter.y-138-height,224,184);
}

function drawEffects(layer,now){
  for(const e of effects){
    if((e.layer||'front')!==layer)continue;
    const progress=Math.min(1,Math.max(0,e.t/e.life));
    const frame=Math.min(5,Math.floor(progress*6));
    ctx.save();
    ctx.globalAlpha=Math.min(1,(1-progress)*1.55);
    const sprite=effectSprites[e.type];
    if(sprite){
      const [row,width,height]=sprite;
      ctx.translate(e.x,e.y);
      ctx.scale(e.dir||1,1);
      drawCombatArt(row,frame,0,0,width,height);
    }else if(e.type==='flash'){
      ctx.globalAlpha=(1-progress)*.64;
      ctx.fillStyle=e.color;
      ctx.fillRect(0,0,canvas.width,canvas.height);
    }else if(e.type==='axeArc'){
      ctx.translate(e.x,e.y);ctx.scale(e.dir,1);
      drawCombatArt(e.big?5:4,frame,0,0,e.big?207:170,e.big?156:126);
    }else if(e.type==='slam'){
      drawCombatArt(e.big?7:6,frame,e.x,e.y-(e.big?54:47),e.big?219:170,e.big?176:153);
    }else if(e.type==='axeSpinHalf'){
      const front=e.half==='bottom';
      const row=(e.big?10:8)+(front?1:0);
      const phase=valkyrieSpinProgress(now-e.startedAt,e.big)*6;
      const current=Math.floor(phase),mix=phase-current;
      const x=e.owner.x+e.owner.w/2,y=e.owner.y+e.owner.h/2+7;
      ctx.translate(x,y);
      ctx.scale(e.owner.facing,1);
      ctx.globalAlpha=1-mix;
      drawCombatArt(row,current,0,0,e.r*2.26,124);
      ctx.globalAlpha=mix;
      drawCombatArt(row,(current+1)%6,0,0,e.r*2.26,124);
    }else if(e.type==='dashWind'){
      ctx.translate(e.owner.x+e.owner.w/2-e.dir*progress*30,e.owner.y+20);
      ctx.scale(e.dir,1);
      drawCombatArt(e.big?13:12,frame,-10,0,e.big?189:159,e.big?106:93);
    }else if(e.type==='goddess'){
      drawGoddess(e,frame);
    }else if(e.type==='elementSwitch'){
      drawCombatArt(25,frame,e.x,e.y,98,97);
      drawCombatArt(18+e.element,frame,e.x,e.y-26-progress*22,84,60);
    }else if(e.type==='ring'){
      const radius=e.r||100;
      drawCombatArt(25,frame,e.x,e.y,radius*2.8,radius*2.1);
    }else if(e.type==='lightningCharge'){
      ctx.translate(e.owner.x+e.owner.w/2+e.dir*34,e.owner.y+19);
      ctx.scale(e.dir,1);
      ctx.globalAlpha=.48+.48*progress;
      const scale=.18+.12*progress;
      ctx.scale(scale,scale);
      drawLightningOrb(frame);
    }else if(e.type==='earthWarning'){
      const pulse=.87+.13*Math.sin(progress*Math.PI*7);
      drawCombatArt(23,frame,e.x,e.y-3-38*pulse,(e.r||72)*2.26,160*pulse);
    }else if(e.type==='earthSpike'){
      drawSpellArt(3,frame,e.x-79,e.y-100,158,110);
    }
    ctx.restore();
  }
}

const hudSkills=['basic','s1','s2','ult','dodge'];
const hudSkillNames={
  swordsman:['베기','돌진 베기','X자 베기','찌르고 올려베기','돌진 회피'],
  archer:['화살 쏘기','3연사','다중사','화살비','돌진 회피'],
  valkyrie:['도끼 휘두르기','돌진 내려찍기','도끼 돌리기','발키리 강림','몸통박치기'],
  mage:['마법 투사체','속성 전환','원소 마법','4원소 폭주','순간 이동']
};
function buildSkillHud(f){
  const strip=document.getElementById('p'+f.player+'Skills');
  const hp=document.getElementById('p'+f.player+'Hp');
  const sp=document.getElementById('p'+f.player+'Ult');
  f.hud={hp,sp,slots:[]};
  strip.classList.toggle('is-cpu',Boolean(f.cpu));
  strip.replaceChildren();
  hudSkills.forEach((skill,index)=>{
    const slot=document.createElement('div');
    const key=f.bind[skill]==='Semicolon'?';':f.bind[skill].slice(3);
    slot.className='skill-slot';slot.title=hudSkillNames[f.id][index]+' · '+key;
    slot.setAttribute('aria-label',slot.title);
    slot.style.setProperty('--icon-x',index*25+'%');
    slot.innerHTML='<span class="skill-art" aria-hidden="true"></span><kbd aria-hidden="true"></kbd><span class="skill-status" aria-hidden="true"></span>';
    slot.querySelector('kbd').textContent=key;
    f.hud.slots.push({slot,status:slot.querySelector('.skill-status')});
    strip.appendChild(slot);
  });
}
function skillHudState(f,type,now){
  let end=f.cd[type],start=f.cdStart[type];
  if(f.id==='archer'&&(type==='basic'||type==='s1')&&f.archerShotReady>end){
    end=f.archerShotReady;start=f.archerShotStart;
  }
  if(now<end){
    const remaining=end-now;
    return {unfilled:100*remaining/Math.max(1,end-start),text:(Math.ceil(remaining/100)/10).toFixed(1)};
  }
  if(type==='ult'&&f.ult<100)return {unfilled:100,text:Math.floor(f.ult)+'%'};
  if(type==='s2'&&f.charging)return {unfilled:0,text:'충전'};
  return {unfilled:0,text:''};
}
function updateHud(now){
  if(bossRoomActive)updateBossVitals();
  for(const f of fighters){
    if(!f.hud)continue;
    f.hud.hp.style.width=100*f.hp/f.maxHp+'%';
    f.hud.sp.style.width=f.ult+'%';
    const row=f.id==='mage'?4+f.element:f.id==='valkyrie'
      ?(now>=f.awakenedFrom&&now<f.awakenedUntil?3:2):f.id==='archer'?1:0;
    f.hud.slots.forEach(({slot,status},index)=>{
      const {unfilled,text}=skillHudState(f,hudSkills[index],now);
      slot.style.setProperty('--icon-y',row/7*100+'%');
      slot.style.setProperty('--unfilled',Math.min(100,unfilled)+'%');
      if(status.textContent!==text)status.textContent=text;
    });
  }
}
