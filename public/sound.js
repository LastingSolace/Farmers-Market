import {worldOffsets,contractHubAccess} from '/farm-config.js';

export function createSoundEffects(){
  let context,master,noise,engine,engineGain,windGain,machineGain,lastAmbient=0;
  let volume=Number(localStorage.getItem('acre-effects-volume')??50);
  if(!Number.isFinite(volume))volume=50;
  volume=Math.max(0,Math.min(100,volume));
  function oscillator(frequency,type,gain){
    const source=context.createOscillator(),level=context.createGain();
    source.type=type;source.frequency.value=frequency;level.gain.value=gain;
    source.connect(level).connect(master);source.start();
    return {source,level};
  }
  function unlock(){
    if(!context){
      context=new AudioContext();
      master=context.createGain();master.gain.value=volume*.001;
      const limiter=context.createDynamicsCompressor();
      limiter.threshold.value=-18;limiter.ratio.value=6;
      master.connect(limiter).connect(context.destination);
      noise=context.createBuffer(1,context.sampleRate*3,context.sampleRate);
      const samples=noise.getChannelData(0);
      let smooth=0;
      for(let i=0;i<samples.length;i++){smooth=.85*smooth+.15*(Math.random()*2-1);samples[i]=smooth;}
      const wind=context.createBufferSource(),filter=context.createBiquadFilter();
      wind.buffer=noise;wind.loop=true;filter.type='lowpass';filter.frequency.value=600;
      windGain=context.createGain();windGain.gain.value=0;
      wind.connect(filter).connect(windGain).connect(master);wind.start();
      const motor=oscillator(55,'triangle',0);engine=motor.source;engineGain=motor.level;
      const machine=oscillator(130,'sine',0);machineGain=machine.level;
    }
    if(context.state==='suspended')context.resume().catch(()=>{});
  }
  function setVolume(value){
    volume=Math.max(0,Math.min(100,value));
    localStorage.setItem('acre-effects-volume',String(volume));
    if(master)master.gain.setTargetAtTime(volume*.001,context.currentTime,.03);
  }
  function spatial(point,pose){
    if(!point)return {gain:1,pan:0};
    const offset=worldOffsets[pose.area];
    const dx=point.x-pose.x-offset.x,dz=point.z-pose.z-offset.z;
    const distance=Math.hypot(dx,dz);
    return {gain:Math.max(0,1-distance/55)**2,pan:Math.max(-1,Math.min(1,(dx*Math.cos(pose.yaw)-dz*Math.sin(pose.yaw))/Math.max(1,distance)))};
  }
  function effect(kind,point,pose){
    if(!context||context.state!=='running'||!volume)return;
    const at=context.currentTime,{gain,pan}=point?spatial(point,pose):{gain:1,pan:0};
    if(gain<.001)return;
    if(kind==='whoosh'){
      const source=context.createBufferSource(),filter=context.createBiquadFilter(),envelope=context.createGain();
      source.buffer=noise;
      source.playbackRate.value=.9+Math.random()*.2;
      filter.type='bandpass';filter.Q.value=.7;
      filter.frequency.setValueAtTime(300,at);
      filter.frequency.exponentialRampToValueAtTime(2000,at+.11);
      filter.frequency.exponentialRampToValueAtTime(380,at+.31);
      envelope.gain.setValueAtTime(.0001,at);
      envelope.gain.exponentialRampToValueAtTime(.65*gain,at+.10);
      envelope.gain.exponentialRampToValueAtTime(.0001,at+.34);
      source.connect(filter).connect(envelope).connect(master);
      source.start(at,Math.random()*2);source.stop(at+.35);
      source.onended=()=>{source.disconnect();filter.disconnect();envelope.disconnect()};
      return;
    }
    const specs={
      click:[700,430,.045,.08,'sine'],
      impact:[150,48,.17,.32,'triangle'],
      rifle:[240,65,.16,.26,'sawtooth'],
      shotgun:[100,32,.29,.38,'triangle'],
      machinery:[260,560,.7,.13,'sine'],
      water:[650,260,.26,.13,'sine'],
      chirp:[1400,2200,.13,.045,'sine'],
    };
    const [start,end,duration,loudness,type]=specs[kind]??specs.impact;
    const source=context.createOscillator(),envelope=context.createGain(),panner=context.createStereoPanner();
    source.type=type;source.frequency.setValueAtTime(start,at);source.frequency.exponentialRampToValueAtTime(end,at+duration);
    envelope.gain.setValueAtTime(.0001,at);envelope.gain.exponentialRampToValueAtTime(loudness*gain,at+.006);
    envelope.gain.exponentialRampToValueAtTime(.0001,at+duration);
    panner.pan.value=pan;source.connect(envelope).connect(panner).connect(master);
    source.start();source.stop(at+duration+.02);
    source.onended=()=>{source.disconnect();envelope.disconnect();panner.disconnect()};
    if(['rifle','shotgun','impact','water'].includes(kind)){
      const burst=context.createBufferSource(),filter=context.createBiquadFilter(),level=context.createGain();
      burst.buffer=noise;filter.type='lowpass';filter.frequency.value=kind==='water'?1800:kind==='impact'?700:3500;
      level.gain.setValueAtTime(loudness*gain*2,at);level.gain.exponentialRampToValueAtTime(.0001,at+duration);
      burst.connect(filter).connect(level).connect(panner);
      burst.start();burst.stop(at+duration);
      burst.onended=()=>{burst.disconnect();filter.disconnect();level.disconnect()};
    }
  }
  function update(state,pose,entered,riding,previous){
    if(!context)return;
    const at=context.currentTime;
    if(document.hidden||!entered){master.gain.setTargetAtTime(0,at,.1);return;}
    master.gain.setTargetAtTime(volume*.001,at,.1);
    const world=worldOffsets[pose.area],tractor=state?.tractor;
    const distance=tractor?Math.hypot(tractor.x-pose.x-world.x,tractor.z-pose.z-world.z):100;
    const moving=previous&&Math.hypot(previous.x-pose.x,previous.z-pose.z)>.002;
    engineGain.gain.setTargetAtTime(tractor?.rider?(riding ? .15 : Math.max(0,1-distance/30)*.10):0,at,.15);
    engine.frequency.setTargetAtTime(riding&&moving?82:52,at,.15);
    windGain.gain.setTargetAtTime(pose.area==='city' ? .035 : .12+Math.sin(at*.23)*.025,at,.6);
    machineGain.gain.setTargetAtTime(pose.area==='city' ? .012 : 0,at,.5);
    if(at-lastAmbient>7&&pose.area!=='city'){lastAmbient=at;effect('chirp');}
  }
  function events(next,previous,pose){
    if(!previous)return;
    const old=[previous.specialists?.defender,...(previous.defenders??[])];
    [next.specialists?.defender,...(next.defenders??[])].forEach((guard,index)=>{
      if(guard?.shotAt&&guard.shotAt!==old[index]?.shotAt&&next.now-guard.shotAt<1000){
        effect('rifle',{x:guard.x+worldOffsets.farm.x,z:guard.z+worldOffsets.farm.z},pose);
      }
    });
    if(next.contractBoard?.pod?.at!==previous.contractBoard?.pod?.at){
      const hub=next.structures.find(s=>s.kind==='contractHub');
      if(hub){const p=contractHubAccess(hub);effect('machinery',{x:p.x+worldOffsets.farm.x,z:p.z+worldOffsets.farm.z},pose);}
    }
  }
  document.addEventListener('multi-tool-swing',()=>effect('whoosh'));
  document.addEventListener('pointerdown',unlock);
  document.addEventListener('keydown',unlock);
  document.addEventListener('click',event=>{if(event.target.closest('button:not(:disabled)'))effect('click')});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden&&context)context.suspend().catch(()=>{});
  });
  return {effect,events,update,setVolume,get volume(){return volume}};
}
