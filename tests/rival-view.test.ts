import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyUpgrades} from '../src/data.ts';
import {Race} from '../src/race.ts';
import {placePlate,rivalCandidates,rivalSummary} from '../src/rival-view.ts';

test('The plate slides around the player while pointing at the same car and yields to a crowded HUD',()=>{
  const car={x:330,y:175,scale:20};
  const player={left:265,right:300,top:128,bottom:180};
  const count={left:390,right:450,top:130,bottom:190};
  const lap={left:210,right:370,top:15,bottom:95};
  const blocks=[player,count,lap];
  const small=placePlate(car,76,40,568,320,blocks)!;
  assert.equal(small.left+small.pointer,car.x);
  assert(small.left>player.right&&small.left+76<count.left&&small.top>lap.bottom);
  assert.equal(placePlate(car,134,29,568,320,blocks),undefined);
  const meter={left:210,right:360,top:207,bottom:288};
  assert.equal(placePlate({...car,y:265},76,40,568,320,[meter]),undefined);
});

test('Edge placements stay on screen without detaching the pointer from the car',()=>{
  for(const x of [16,26,160,299,304]){
    const spot=placePlate({x,y:250,scale:28},76,40,320,568,[])!;
    assert(spot.left>=6&&spot.left+76<=314);
    assert.equal(spot.left+spot.pointer,x);
    assert(spot.pointer>=10&&spot.pointer<=66);
  }
  for(const [x,y] of [[0,250],[310,250],[160,20],[160,570]]){
    assert.equal(placePlate({x,y,scale:28},76,40,320,568,[]),undefined);
  }
});

test('Nearest live rival wins with a small switching margin and priority for a marked attacker',()=>{
  const race=new Race('viper',emptyUpgrades(),'combat',4,12);
  const [player,vega,nova]=race.racers;
  const first=(id=-1)=>rivalCandidates(race,id)[0]?.r;
  assert.equal(first(),vega);
  assert.equal(first(nova.id),nova);
  nova.body.x=player.body.x+160;nova.body.y=player.body.y;
  assert.equal(first(nova.id),vega);
  race.sunset!.charge={attacker:nova,phase:'warning',lane:0,remaining:1};
  assert.equal(first(),nova);
  nova.destroyed=1;assert.equal(first(),vega);
  nova.destroyed=0;nova.finished=10;assert.equal(first(),vega);
  nova.finished=0;nova.body.x=player.body.x+451;assert.equal(first(),vega);
  player.destroyed=1;assert.equal(first(),undefined);
});

test('Finish comparison uses the adjacent finisher, handles ties and freezes second place for winners',()=>{
  const race=new Race('viper',emptyUpgrades(),'classic',1,12);
  const [player,vega,nova]=race.racers;
  player.finished=100;vega.finished=96;nova.finished=99.6;race.finish();
  assert.equal(race.result!.position,3);
  assert.match(rivalSummary(race.result!),/앞차 K\. NOVA \(GUARD\) · 0\.40초 차/);
  nova.finished=vega.finished=0;race.finish();
  assert.equal(race.result!.position,1);
  nova.progress=1e4;
  assert.equal(race.standings[1],nova);
  assert.match(rivalSummary(race.result!),/완주 당시 2위 R\. VEGA \(LATE\)$/);
  assert.match(rivalSummary({...race.result!,rival:{name:'A',style:'RUSH',gap:0}}),/동시 완주/);
});

test('Boss, solo and online races retain their existing labels and results',()=>{
  for(const race of [new Race('viper',emptyUpgrades(),'boss'),new Race('viper',emptyUpgrades(),'time'),
    new Race('viper',emptyUpgrades(),'combat',1,12,0,true),Race.lesson()]){
    assert.deepEqual(rivalCandidates(race,-1),[]);
    race.player.finished=102;race.finish();
    assert.equal(race.result!.rival,undefined);
    assert.equal(rivalSummary(race.result!),'상세 주행 기록');
  }
});
