import Peer, {type DataConnection} from 'peerjs';
import { CIRCUITS, validRegion } from './circuits.ts';
import {angleDelta, CARS} from './data.ts';
import {neutralInput, type Input} from './physics.ts';
import {type Race, type RaceEvent} from './race.ts';
import {NET_VERSION, networkRace, snapshot, validInput, validMembers, validSnapshot, applySnapshot, type Member, type Snapshot} from './net-state.ts';

type Link={connection:DataConnection;seen:number;input:Input;inputAt:number;loaded:boolean;resetAt:number;window:number;messages:number};
export class OnlineRoom {
  peer:Peer;code:string;host:boolean;members:Member[]=[];links=new Map<string,Link>();status='connecting';message='서버에 연결하는 중…';race?:Race;match=0;ping=0;closed=false;
  onChange=()=>{};onStart:(race:Race)=>Promise<void>=async()=>{};onError:(message:string)=>void=()=>{};
  private timer:number;private openedAt=performance.now();private seed=0;private events:RaceEvent[]=[];private nextState?:Snapshot;private from:number[][]=[];private blend=1;private inputTicks=0;private pendingItem=false;private held=false;private loadedSelf=false;
  region=0;
  constructor(car:string,code?:string,region=0){
    this.region=validRegion(region)?region:0;
    this.host=!code;this.code=code??Array.from(crypto.getRandomValues(new Uint8Array(8)),n=>'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[n%32]).join('');
    // shortcut: public signaling + STUN cannot cross every firewall; add managed TURN for restricted networks.
    this.peer=this.host?new Peer('road-havoc-v1-'+this.code,{debug:0}):new Peer({debug:0});
    this.peer.on('open',()=>{
      if(this.closed)return;
      if(this.host){this.members=[{peer:this.peer.id,car,ready:true}];this.status='lobby';this.message='방 코드를 친구에게 보내세요.';this.onChange();}
      else this.attach(this.peer.connect('road-havoc-v1-'+this.code,{reliable:true,serialization:'json'}),car);
    });
    this.peer.on('connection',connection=>{if(!this.host||this.links.size>=3||this.status!=='lobby'){connection.on('open',()=>{connection.send({type:'error',message:this.status==='lobby'?'방이 가득 찼습니다.':'이미 경기가 시작된 방입니다.'});setTimeout(()=>connection.close(),300);});return;}this.attach(connection,car);});
    this.peer.on('error',error=>{if(this.closed)return;if(this.status==='racing'&&this.links.size||this.host&&this.peer.open&&error.type==='webrtc')return;const messages:Record<string,string>={'peer-unavailable':'방을 찾을 수 없습니다. 코드를 확인해 주세요.','unavailable-id':'방 코드가 사용 중입니다. 새 방을 만들어 주세요.','network':'연결 서버에 접속하지 못했습니다. 인터넷 연결을 확인해 주세요.','browser-incompatible':'이 브라우저는 온라인 연결을 지원하지 않습니다.'};this.fail(messages[error.type]??'온라인 연결에 실패했습니다. 다른 네트워크에서 다시 시도해 주세요.');});
    this.peer.on('disconnected',()=>{if(!this.closed)this.peer.reconnect();});
    this.timer=window.setInterval(()=>this.watch(),1000);
  }
  private send(link:Link,message:unknown){if(link.connection.open&&link.connection.dataChannel.bufferedAmount<65536)link.connection.send(message);}
  private broadcast(message:unknown){for(const link of this.links.values())this.send(link,message);}
  private lobby(){this.broadcast({type:'lobby',version:NET_VERSION,region:this.region,members:this.members});this.onChange();}
  private attach(connection:DataConnection,car:string){
    const link:Link={connection,seen:performance.now(),input:neutralInput(),inputAt:0,loaded:false,resetAt:-10000,window:performance.now(),messages:0};this.links.set(connection.peer,link);
    connection.on('open',()=>{if(!this.host)this.send(link,{type:'hello',version:NET_VERSION,car});});
    connection.on('data',data=>{
      if(this.closed)return;const now=performance.now();if(now-link.window>1000){link.window=now;link.messages=0;}
      if(++link.messages>100||!data||typeof data!=='object'||JSON.stringify(data).length>65536){connection.close();return;}
      link.seen=now;this.receive(link,data as Record<string,unknown>);
    });
    connection.on('close',()=>this.depart(connection.peer));connection.on('error',()=>this.depart(connection.peer));
  }
  private receive(link:Link,m:Record<string,unknown>){
    if(m.type==='leave'){link.connection.close();this.depart(link.connection.peer);return;}
    if(m.type==='ping'&&typeof m.time==='number'){this.send(link,{type:'pong',time:m.time});return;}
    if(m.type==='pong'&&typeof m.time==='number'){this.ping=Math.max(0,Math.round(performance.now()-m.time));return;}
    if(this.host){
      if(m.type==='hello'&&this.status==='lobby'&&!this.members.some(x=>x.peer===link.connection.peer)){
        if(m.version!==NET_VERSION||!CARS.some(c=>c.id===m.car)||this.members.length>=4){this.send(link,{type:'error',message:'게임 버전이나 방 참가 정보를 확인해 주세요.'});setTimeout(()=>link.connection.close(),300);return;}
        this.members.push({peer:link.connection.peer,car:m.car as string,ready:false});this.lobby();
      }
      const index=this.members.findIndex(x=>x.peer===link.connection.peer);if(index<0)return;
      if(m.type==='ready'&&this.status==='lobby'&&typeof m.ready==='boolean'){this.members[index].ready=m.ready;this.lobby();}
      if(m.type==='loaded'&&this.status==='loading'&&m.match===this.match){link.loaded=true;this.launch();}
      if(m.type==='input'&&m.match===this.match&&this.status==='racing'&&validInput(m.input)){link.input={...m.input,item:link.input.item||m.input.item};link.inputAt=performance.now();}
      if(m.type==='reset'&&m.match===this.match&&this.race&&!this.race.matchOver&&performance.now()-link.resetAt>2000){link.resetAt=performance.now();this.race.reset(this.race.racers[index]);}
      return;
    }
    if(m.type==='error'){this.fail(typeof m.message==='string'?m.message.slice(0,160):'방 연결이 종료되었습니다.');return;}
    if(m.type==='lobby'&&m.version===NET_VERSION&&validRegion(m.region)&&validMembers(m.members)&&m.members[0].peer===link.connection.peer&&m.members.some(x=>x.peer===this.peer.id)){
      this.region=m.region as number;this.members=m.members;this.status='lobby';this.message='준비를 누른 뒤 호스트의 출발을 기다리세요.';this.onChange();
    }
    if(m.type==='start'&&this.status==='lobby'&&Number.isSafeInteger(m.match)&&Number.isSafeInteger(m.seed)&&validRegion(m.region)&&validMembers(m.members)&&m.members[0].peer===link.connection.peer&&m.members.some(x=>x.peer===this.peer.id)){
      this.region=m.region as number;this.members=m.members;this.match=m.match as number;this.seed=m.seed as number;void this.prepare();
    }
    if(m.type==='go'&&m.match===this.match&&this.status==='loading'&&this.race){this.status='racing';this.race.paused=false;this.message='';this.onChange();}
    if(m.type==='hold'&&typeof m.held==='boolean'&&this.race&&this.status==='racing'){this.held=m.held;this.race.paused=m.held;this.message=m.held?'호스트가 돌아오기를 기다리는 중…':'';this.onChange();}
    if(m.type==='state'&&this.status==='racing'&&validSnapshot(m)&&m.match===this.match&&this.race&&m.region===this.region&&m.rockSeed===this.race.rockfall?.seed&&m.tick>=this.race.tick){
      this.from=this.race.racers.map(r=>[r.body.x,r.body.y,r.body.heading]);this.nextState=m;this.blend=0;applySnapshot(this.race,m);
    }
  }
  setRegion(region:number){if(!this.host||this.status!=='lobby'||!validRegion(region))return;this.region=region;this.members.forEach(m=>m.ready=m.peer===this.peer.id);this.message=CIRCUITS[region].name+' · 코스 변경, 다시 준비해 주세요.';this.lobby();}
  ready(){const own=this.members.find(m=>m.peer===this.peer.id);if(!own||this.status!=='lobby')return;if(this.host){own.ready=!own.ready;this.lobby();}else this.broadcast({type:'ready',ready:!own.ready});}
  start(){
    if(!this.host||this.status!=='lobby'||this.members.length<2||!this.members.every(m=>m.ready))return;
    // A connection that has not joined the roster must not block the ready drivers.
    for(const [peer,link] of this.links)if(!this.members.some(m=>m.peer===peer)){this.send(link,{type:'error',message:'경기가 시작되어 참가가 마감되었습니다.'});this.links.delete(peer);setTimeout(()=>link.connection.close(),300);}
    this.match++;this.seed=Date.now()%2147483647;for(const link of this.links.values())link.loaded=false;this.broadcast({type:'start',match:this.match,seed:this.seed,region:this.region,members:this.members});void this.prepare();
  }
  rematch(){if(!this.host||!this.race?.matchOver)return;this.race.paused=true;this.members=this.members.filter(m=>m.peer===this.peer.id||this.links.has(m.peer));this.members.forEach(m=>m.ready=m.peer===this.peer.id);this.status='lobby';this.message='다음 경기를 준비하세요.';this.lobby();}
  private async prepare(){
    this.status='loading';this.loadedSelf=false;this.openedAt=performance.now();this.events=[];this.nextState=undefined;this.from=[];this.held=false;this.pendingItem=false;this.inputTicks=0;this.message='모든 드라이버가 출발선을 준비하고 있습니다.';this.onChange();
    try{const race=networkRace(this.members,this.peer.id,this.seed,this.region);race.remote=!this.host;race.advance=dt=>this.advance(dt);this.race=race;await this.onStart(race);if(this.closed)return;this.loadedSelf=true;if(this.host)this.launch();else this.broadcast({type:'loaded',match:this.match});}catch{this.fail('경기 화면을 준비하지 못했습니다. 방에 다시 참가해 주세요.');}
  }
  private launch(){if(this.status!=='loading'||!this.loadedSelf||!this.race||!this.links.size||![...this.links.values()].every(l=>l.loaded))return;this.status='racing';this.race.paused=false;this.message='';this.broadcast({type:'go',match:this.match});this.onChange();}
  private advance(dt:number){
    const race=this.race!;
    if(this.host){
      // Freeze the finish order; keep final delivery at the same 20 Hz as live snapshots.
      if(race.matchOver){if(++this.inputTicks%6===0)this.broadcast(snapshot(race,this.match,[]));return;}
      for(const [peer,link] of this.links){const index=this.members.findIndex(m=>m.peer===peer);if(index<0)continue;race.racers[index].input=performance.now()-link.inputAt<600?{...link.input}:neutralInput();link.input.item=false;}
      const before=race.events.length;race.update(dt);this.events.push(...race.events.slice(before));
      const humans=race.racers.filter(r=>race.humanIds.has(r.id)),first=Math.min(...humans.filter(r=>r.finished).map(r=>r.finished));
      if(humans.every(r=>r.finished)||race.time>first+45||race.time>360){race.matchOver=true;race.finish();}
      if(race.tick%6===0||race.matchOver){this.broadcast(snapshot(race,this.match,this.events));this.events=[];}
    }else{
      this.pendingItem ||=race.player.input.item;
      if(++this.inputTicks%4===0){this.broadcast({type:'input',match:this.match,input:{...race.player.input,item:this.pendingItem}});this.pendingItem=false;}
      if(this.nextState){this.blend=Math.min(1,this.blend+dt/.05);this.race!.racers.forEach((r,i)=>{const from=this.from[i],to=this.nextState!.cars[i].b;r.body.x=from[0]+(to[0]-from[0])*this.blend;r.body.y=from[1]+(to[1]-from[1])*this.blend;r.body.heading=from[2]+angleDelta(to[4],from[2])*this.blend;r.body.px=r.body.x;r.body.py=r.body.y;r.body.previousHeading=r.body.heading;});}
    }
  }
  reset(){if(!this.race||this.race.matchOver)return;if(this.host)this.race.reset(this.race.player);else this.broadcast({type:'reset',match:this.match});}
  hold(held:boolean){if(!this.host||!this.race||this.race.matchOver||this.status!=='racing')return;this.held=held;this.race.paused=held;this.message=held?'호스트가 돌아오기를 기다리는 중…':'';this.broadcast({type:'hold',held});this.onChange();}
  private depart(peer:string){
    if(!this.links.delete(peer)||this.closed)return;
    if(!this.host){this.fail('호스트가 방을 나갔습니다. 새 방에서 다시 만나요.');return;}
    if(this.status==='lobby'){this.members=this.members.filter(m=>m.peer!==peer);this.lobby();}
    else if(this.status==='loading'){this.fail('참가자가 준비 중 연결을 종료했습니다. 방을 다시 만들어 주세요.');}
    else if(this.race){const index=this.members.findIndex(m=>m.peer===peer);this.race.humanIds.delete(index);this.race.racers[index].name='AI · DRIVER '+(index+1);this.message=`DRIVER ${index+1} 연결 종료 · AI가 이어서 운전합니다.`;this.onChange();}
  }
  private watch(){
    if(this.closed)return;const now=performance.now();
    if(this.status==='connecting'&&now-this.openedAt>18000){this.fail('연결 시간이 초과되었습니다. 방 코드와 네트워크를 확인해 주세요.');return;}
    if(this.status==='loading'&&now-this.openedAt>45000){this.fail('참가자의 경기 준비 시간이 초과되었습니다.');return;}
    for(const [peer,link] of this.links){if(now-link.seen>(link.connection.open?8000:18000)){link.connection.close();this.depart(peer);}else this.send(link,{type:'ping',time:now});}
  }
  private fail(message:string){this.close();this.onError(message);}
  close(){if(this.closed)return;this.broadcast({type:'leave'});this.closed=true;clearInterval(this.timer);if(this.race)this.race.paused=true;this.peer.destroy();this.links.clear();}
}
