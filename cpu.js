const cpuPreferredDistance={archer:305,mage:220,swordsman:85,valkyrie:48};

class CpuController {
  constructor(){
    this.airGoal=null;
    this.drop=null;
    this.nextAttack=0;
    this.nextElement=0;
    this.nextJump=0;
    this.nextDefense=0;
    this.releaseChargeAt=0;
    this.seenShots=new WeakMap();
  }

  update(f,t,now){
    const input={};
    if(f.dead||!t||t.dead||f.carriedBy)return input;
    const x=f.x+f.w/2,tx=t.x+t.w/2;
    const dx=tx-x,gap=Math.abs(dx),dy=t.y-f.y;
    const ranged=f.id==='archer'||f.id==='mage';
    const shotY=f.y+20;
    const clear=shotY>=t.y-9&&shotY<=t.y+t.h+9&&terrainContact(x,shotY,dx,0)===Infinity;
    const incoming=this.observeProjectiles(f,now);
    const movable=now>=f.stunUntil&&now>f.lock;
    const floor=this.platformBelow(f);
    const targetFloor=this.platformBelow(t);
    const samePlatform=floor!==null&&floor===targetFloor;
    const crossing=this.drop!==null||this.airGoal!==null||(!samePlatform&&!f.onGround);

    if(now<f.spinningUntil){
      if(samePlatform){
        const [left,right]=this.bounds(floor);
        this.steer(input,Math.max(left,Math.min(right,tx))-x,18);
      }
      return input;
    }

    if(f.onGround){
      this.airGoal=null;
      if(this.drop&&floor!==this.drop.from)this.drop=null;
    }
    if(this.drop){
      const {dir,goal,from}=this.drop;
      this.steer(input,f.y+f.h>from[1]+9?goal-x:dir,0);
    }else if(this.airGoal!==null){
      this.steer(input,this.airGoal-x);
    }else if(f.onGround&&floor&&targetFloor&&floor!==targetFloor&&!(ranged&&clear&&gap<425)){
      const next=this.route(f,floor,targetFloor);
      if(next){
        const [left,right]=this.jumpBounds(f,floor);
        const [nextLeft,nextRight]=this.jumpBounds(f,next);
        const desired=Math.max(nextLeft,Math.min(nextRight,tx));
        const drop=this.dropRoute(f,floor,next,x,desired);
        if(drop){
          this.drop=drop;
          this.steer(input,drop.dir,0);
          return input;
        }
        const reach=this.jumpReach(f,floor,next);
        const launch=Math.max(left,Math.min(right,desired));
        this.steer(input,launch-x);
        if(movable&&!f.charging&&now>=this.nextJump&&Math.abs(launch-x)<7&&x+reach>=nextLeft&&x-reach<=nextRight){
          this.airGoal=Math.max(nextLeft,Math.min(nextRight,desired,x+reach));
          if(this.airGoal<x-reach)this.airGoal=x-reach;
          this.steer(input,this.airGoal-x);
          input.jump=true;
          this.nextJump=now+180;
        }
      }
    }else if(!f.onGround){
      const safe=floor||this.closestLanding(f);
      if(safe){
        const [left,right]=this.bounds(safe);
        this.steer(input,Math.max(left,Math.min(right,tx))-x);
      }
    }else if(floor){
      const [left,right]=this.bounds(floor);
      const distance=f.id==='mage'&&f.element===3?165:cpuPreferredDistance[f.id];
      const desired=gap<distance-25||gap>distance+35 ? tx-Math.sign(dx||f.facing)*distance : x;
      this.steer(input,Math.max(left,Math.min(right,desired))-x);
    }

    if(f.charging){
      const shotReady=clear&&this.shotWindow(f,t,840,0);
      input.s2=now<this.releaseChargeAt&&(gap>95||!shotReady)&&(incoming===Infinity||!shotReady);
      if(shotReady)this.steer(input,dx,0);
      return input;
    }
    if(!movable||input.jump)return input;
    if(now>=this.nextDefense&&now>=f.cd.dodge&&floor&&f.onGround){
      const meleeThreat=gap<145&&Math.abs(dy)<65&&dx*t.facing<0
        &&['basic','s1','s2'].includes(t.spriteAction)
        &&now>=t.spriteActionStart+185&&now<t.spriteActionUntil;
      const bodyCheck=f.id==='valkyrie'&&samePlatform&&gap>=65&&gap<=130;
      if(incoming<Infinity||meleeThreat||bodyCheck){
        this.nextDefense=now+420;
        const [left,right]=this.bounds(floor);
        const retreat=-Math.sign(dx||f.facing);
        const directions=bodyCheck?[-retreat,retreat]:[retreat,-retreat];
        const distance=f.id==='mage'?195:135;
        const safe=directions.find(dir=>x+dir*distance>=left&&x+dir*distance<=right);
        if(safe&&(!bodyCheck||incoming<Infinity||meleeThreat||safe===-retreat)){
          this.steer(input,safe,0);
          input.dodge=true;
          return input;
        }
      }
    }
    if(now<this.nextAttack)return input;
    this.nextAttack=now+235+Math.random()*95;

    if(incoming<Infinity&&f.onGround&&now>=this.nextJump&&Math.random()<.55){
      // Keep the jump over the current platform instead of leaping into a gap.
      if(floor){
        const [left,right]=this.bounds(floor);
        this.steer(input,Math.max(left,Math.min(right,x))-x);
      }
      input.jump=true;
      this.nextJump=now+440;
      return input;
    }
    if(crossing)return input;
    const action=this.pickAttack(f,t,now,gap,dy,clear,samePlatform);
    if(!action)return input;
    // A short, variable reaction gap keeps it from immediately using every ready skill.
    this.nextAttack=now+410+Math.random()*220;
    if(action==='s2'&&f.id==='archer')this.releaseChargeAt=now+700+Math.random()*500;
    if(action==='s1'&&f.id==='mage')this.nextElement=now+1600;
    input[action]=true;
    // Attacks should face the opponent even when the movement plan was retreating.
    if(action!=='dodge')this.steer(input,dx,0);
    return input;
  }

  pickAttack(f,t,now,gap,dy,clear,samePlatform){
    const ready=type=>now>=f.cd[type]&&
      (f.id!=='archer'||(type!=='basic'&&type!=='s1')||now>=f.archerShotReady);
    const targetFoot=t.y+t.h;
    const descending=Math.abs(t.vy)<120||t.vy>0;
    const predictedGap=Math.abs((t.x-f.x)+(t.vx-f.vx)*.13);
    if(f.id==='archer'){
      if(ready('ult')&&f.ult>=100&&gap<680)return 'ult';
      if(!clear)return '';
      if(ready('s2')&&f.onGround&&gap>=245&&gap<560&&this.shotWindow(f,t,840,.15))return 's2';
      if(ready('s1')&&gap<530&&this.shotWindow(f,t,920,.07))return 's1';
      return ready('basic')&&gap<560&&this.shotWindow(f,t,900,.065)?'basic':'';
    }
    if(f.id==='mage'){
      if(ready('ult')&&f.ult>=100&&gap<360&&Math.abs(dy)<180)return 'ult';
      const earthOpportunity=t.onGround&&gap<310&&Math.abs(t.vx)<150;
      const spellWindow=[
        clear&&gap<415&&this.shotWindow(f,t,560,.075),
        clear&&gap<425&&this.shotWindow(f,t,600,.075),
        clear&&gap<390&&descending&&this.shotWindow(f,t,900,.25),
        earthOpportunity
      ][f.element];
      if(ready('s2')&&spellWindow)return 's2';
      // Cycle towards earth when terrain blocks a shot, then save it for a landing.
      const keepEarth=f.element===3&&ready('s2')&&!clear&&gap<310;
      const preferIce=f.element===0&&gap<150;
      if(ready('s1')&&now>=this.nextElement&&gap<450&&!keepEarth&&(!clear||!ready('s2')||preferIce))return 's1';
      return clear&&ready('basic')&&gap<470&&this.shotWindow(f,t,720,.06)?'basic':'';
    }
    const sameLevel=samePlatform&&Math.abs(dy)<48&&targetFoot>=f.y-20;
    const straightDash=sameLevel&&f.onGround&&t.onGround&&clear;
    if(f.id==='swordsman'){
      if(ready('ult')&&f.ult>=100&&straightDash&&predictedGap>45&&predictedGap<235)return 'ult';
      if(!sameLevel)return '';
      if(ready('s2')&&gap>=30&&gap<145)return 's2';
      if(ready('s1')&&straightDash&&predictedGap>105&&predictedGap<225)return 's1';
      return ready('basic')&&gap<126?'basic':'';
    }
    // Valkyrie transforms before closing in and spins only when she can stay near the target.
    const awakened=now>=f.awakenedFrom&&now<f.awakenedUntil;
    if(ready('ult')&&f.ult>=100&&f.onGround&&gap>125&&gap<390&&Math.abs(dy)<150)return 'ult';
    if(!sameLevel)return '';
    if(ready('s2')&&f.onGround&&t.onGround&&gap<(awakened?102:80)
      &&predictedGap<(awakened?110:85))return 's2';
    if(ready('s1')&&straightDash&&predictedGap>95&&predictedGap<(awakened?235:205))return 's1';
    return ready('basic')&&gap<(awakened?132:118)?'basic':'';
  }

  shotWindow(f,t,speed,windup){
    const x=f.x+f.w/2,tx=t.x+t.w/2;
    const direction=Math.sign(tx-x);
    const travel=Math.max(0,Math.abs(tx-x)-35)/(speed-direction*t.vx);
    const delay=windup+travel;
    const y=t.onGround?t.y:t.y+t.vy*delay+875*delay**2;
    const floor=this.platformBelow(t);
    const targetY=floor?Math.min(y,floor[1]-t.h):y;
    const shotY=f.y+20;
    return Math.abs(tx-x)>32&&shotY>=targetY-5&&shotY<=targetY+t.h+5;
  }

  observeProjectiles(f,now){
    let first=Infinity;
    for(const p of projectiles){
      if(p.target!==f||p.life<=0||Math.abs(p.x-f.x)>400||Math.abs(p.y-f.y)>160)continue;
      if(!this.seenShots.has(p)){this.seenShots.set(p,now);continue;}
      if(now-this.seenShots.get(p)<185)continue;
      const lookAhead=Math.min(.28,p.life);
      const dx=p.vx*lookAhead,dy=p.vy*lookAhead;
      const hit=segmentBox(p.x,p.y,dx,dy,f.x-8,f.y-8,f.x+f.w+8,f.y+f.h+8);
      if(hit===Infinity)continue;
      const terrain=p.piercesTerrain?Infinity:terrainContact(p.x,p.y,dx,dy,p.r?4:0);
      if(hit<terrain)first=Math.min(first,hit*lookAhead);
    }
    return first;
  }

  steer(input,delta,deadZone=7){
    input.left=delta < -deadZone;
    input.right=delta > deadZone;
  }

  bounds(platform){
    const [x,,w]=platform;
    return [Math.max(33,x+12),Math.min(canvas.width-33,x+w-12)];
  }

  platformBelow(f){
    const foot=f.y+f.h;
    return platforms.reduce((best,p)=>{
      const [x,y,w]=p;
      return x<f.x+f.w&&x+w>f.x&&y>=foot-8&&(!best||y<best[1])?p:best;
    },null);
  }

  closestLanding(f){
    const foot=f.y+f.h,x=f.x+f.w/2;
    let result=null,score=Infinity;
    for(const p of platforms){
      if(p[1]<foot)continue;
      const [left,right]=this.bounds(p);
      const cost=Math.max(left-x,x-right,0)+(p[1]-foot)*.3;
      if(cost<score){score=cost;result=p;}
    }
    return result;
  }

  jumpBounds(f,platform){
    const [x,,width]=platform;
    // A jump can launch and land while part of the fighter still overlaps an edge.
    const overhang=f.w/2-8;
    return [Math.max(10+f.w/2,x-overhang),Math.min(canvas.width-10-f.w/2,x+width+overhang)];
  }

  jumpReach(f,from,to){
    const vertical=to[1]-from[1];
    const discriminant=f.c.jump**2+3500*vertical;
    if(discriminant<0)return -1;
    return f.c.speed*(f.c.jump+Math.sqrt(discriminant))/1750-20;
  }

  dropRoute(f,from,to,x,goal){
    if(to[1]<=from[1])return null;
    const half=f.w/2;
    const left=Math.max(10+half,to[0]-half+2);
    const right=Math.min(canvas.width-10-half,to[0]+to[2]+half-2);
    const [start,,width]=from;
    // Allow time to clear the departure platform before steering back beneath it.
    const reach=f.c.speed*(Math.sqrt(2*(to[1]-from[1])/1750)-.1);
    const edges=[
      {edge:start-half-2,dir:-1},
      {edge:start+width+half+2,dir:1}
    ].filter(({edge})=>edge>=10+half&&edge<=canvas.width-10-half
      &&Math.max(left-edge,edge-right,0)<=reach);
    if(!edges.length)return null;
    const {edge,dir}=edges.reduce((a,b)=>Math.abs(a.edge-x)<Math.abs(b.edge-x)?a:b);
    return {from,dir,goal:Math.max(left,Math.min(right,edge+reach,Math.max(edge-reach,goal)))};
  }

  route(f,start,goal){
    const seen=new Set([start]),queue=[[start,null]];
    for(let i=0;i<queue.length;i++){
      const [from,first]=queue[i];
      const [left,right]=this.jumpBounds(f,from);
      for(const to of platforms){
        if(seen.has(to))continue;
        const [a,b]=this.jumpBounds(f,to);
        const canDrop=this.dropRoute(f,from,to,(left+right)/2,(a+b)/2);
        const lowerOverlap=to[1]>from[1]&&a<=right&&b>=left;
        if(!canDrop&&(lowerOverlap||Math.max(a-right,left-b,0)+7>this.jumpReach(f,from,to)))continue;
        if(to===goal)return first||to;
        seen.add(to);queue.push([to,first||to]);
      }
    }
    return null;
  }
}
