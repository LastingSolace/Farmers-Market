import { exchangeLots, marketIntervalMs } from '/farm-config.js';

const codes = ['WHT', 'CRRT', 'TMTO', 'COTN'];
const digits = new Intl.NumberFormat('en');

function number(value){
  return digits.format(value);
}
function signed(value){
  return (value >= 0 ? '+' : '−') + number(Math.abs(value)) + ' CR';
}
function drawChart(canvas, prices, color){
  const ctx=canvas.getContext('2d');
  const {width,height}=canvas;
  const low=Math.floor(Math.min(...prices)*.95);
  const high=Math.ceil(Math.max(...prices)*1.05);
  const left=43, right=width-12, top=12, bottom=height-13;
  const y=price=>bottom-(price-low)/(high-low)*(bottom-top);
  ctx.clearRect(0,0,width,height);
  ctx.font='17px monospace';
  ctx.textAlign='right';
  ctx.textBaseline='middle';
  for(const price of [high,Math.round((low+high)/2),low]){
    ctx.fillStyle='#c2b5cb';
    ctx.fillText(price,left-8,y(price));
    ctx.strokeStyle='#3c3148';
    ctx.beginPath();
    ctx.moveTo(left,y(price));
    ctx.lineTo(right,y(price));
    ctx.stroke();
  }
  const points=prices.map((price,i)=>[left+(right-left)*i/(prices.length-1),y(price)]);
  ctx.beginPath();
  points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
  ctx.lineTo(right,bottom);
  ctx.lineTo(left,bottom);
  const fill=ctx.createLinearGradient(0,top,0,bottom);
  fill.addColorStop(0,color+'48');
  fill.addColorStop(1,color+'10');
  ctx.fillStyle=fill;
  ctx.fill();
  ctx.beginPath();
  points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
  ctx.lineWidth=3;
  ctx.lineJoin='round';
  ctx.strokeStyle=color;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(...points.at(-1),4.5,0,Math.PI*2);
  ctx.fillStyle=color;
  ctx.fill();
}

export function createExchangeView(dialog,send){
  const content=dialog.querySelector('#exchange-content');
  const balance=dialog.querySelector('#exchange-balance');
  const message=dialog.querySelector('#exchange-message');
  let view='shares', units=exchangeLots[0], state;
  function order(label,crop,action,disabled){
    return `<button type="button" class="outline" data-order="${action}" data-crop="${crop}" ${disabled?'disabled':''}>${label}</button>`;
  }
  function render(next=state){
    state=next;
    const {exchange:book,crops,credits}=state;
    const worth=book.positions.reduce((total,p,i)=>{
      const price=book.quotes[i];
      const f=p.future;
      return total+p.shares*price+(f?f.margin+f.side*(price*f.units-f.entryValue):0);
    },credits);
    balance.textContent=`${number(credits)} CR · Exchange equity ${number(worth)} CR`;
    dialog.querySelectorAll('[data-exchange-view]').forEach(button=>{
      button.setAttribute('aria-pressed',String(button.dataset.exchangeView===view));
    });
    const buttons=view==='history'?'':`<div class="exchange-lots" role="group" aria-label="Order size">${exchangeLots.map(size=>
      `<button type="button" class="outline" data-lot="${size}" aria-pressed="${size===units}">${number(size)} units</button>`).join('')}</div>`;
    const help=view==='futures'?'Longs gain when the quote rises. Shorts gain when it falls. Collateral is returned with gains or losses at settlement or when you close.':view==='shares'?'Buy and sell shares in the four crop markets. Shares are held separately from harvested crops.':'';
    const rows=book.history.map(t=>`<tr><td>${t.action}</td><td>${codes[t.crop]}</td><td>${number(t.units)}</td><td>${number(t.price)} CR</td><td>${t.profit===undefined?'—':signed(t.profit)}</td></tr>`).join('');
    const cards=crops.map((crop,i)=>{
      const price=book.quotes[i],p=book.positions[i],f=p.future;
      const margin=crop.price*units;
      const sub=view==='shares'
        ? p.shares?`Holding ${number(p.shares)} · Avg. cost ${number(Math.round(p.cost/p.shares))} CR · ${signed(price*p.shares-p.cost)}`:'No shares held'
        : f?`${f.side>0?'Long':'Short'} ${number(f.units)} · ${signed(f.side*(price*f.units-f.entryValue))} · <span data-expiry="${f.expiry}"></span>`:'No open futures position';
      const actions=view==='shares'
        ? order('Buy · '+number(price*units)+' CR',i,'buyShares',credits<price*units)
          +order('Sell · '+number(price*units)+' CR',i,'sellShares',p.shares<units)
          +order('Flatten',i,'closeShares',!p.shares)
        : order('Long · '+number(margin)+' CR',i,'longFuture',credits<margin||f?.side===-1)
          +order('Short · '+number(margin)+' CR',i,'shortFuture',credits<margin||f?.side===1)
          +order('Close position',i,'closeFuture',!f);
      return `<section class="exchange-card">
        <div class="row"><h3>${codes[i]} <small>${crop.name}</small></h3><strong style="color:${crop.color}">${price} CR</strong></div>
        <p class="exchange-position">${sub}</p>
        <canvas width="590" height="132" data-chart="${i}" aria-label="${crop.name} quote history, current price ${price} credits"></canvas>
        <div class="exchange-actions">${actions}</div>
      </section>`;
    }).join('');
    const html=view==='history'
      ? rows?`<table class="exchange-history"><thead><tr><th>Trade</th><th>Crop</th><th>Units</th><th>Quote</th><th>Gain / loss</th></tr></thead><tbody>${rows}</tbody></table>`:'<p class="exchange-help">No trades yet.</p>'
      : `${buttons}<p class="exchange-help">${help}</p><div class="exchange-grid">${cards}</div>`;
    const stamp=view==='history'?'history':book.tick;
    if(content.dataset.markup!==html||content.dataset.tick!==String(stamp)){
      const focus=content.contains(document.activeElement)?document.activeElement.dataset:null;
      content.innerHTML=html;
      content.dataset.markup=html;
      content.dataset.tick=stamp;
      content.querySelectorAll('[data-chart]').forEach(canvas=>{
        const i=Number(canvas.dataset.chart);
        drawChart(canvas,book.charts[i],crops[i].color);
      });
      const source=focus?.order?content.querySelector(`[data-order="${focus.order}"][data-crop="${focus.crop}"]`)
        : focus?.lot?content.querySelector(`[data-lot="${focus.lot}"]`):null;
      (source?.disabled?dialog.querySelector('[data-exchange-view][aria-pressed="true"]'):source)?.focus({preventScroll:true});
    }
    for(const expiry of content.querySelectorAll('[data-expiry]')){
      const left=Math.max(0,Math.ceil((state.start+Number(expiry.dataset.expiry)*marketIntervalMs-state.now)/1000));
      expiry.textContent=`Settles in ${Math.floor(left/60)}:${String(left%60).padStart(2,'0')}`;
    }
  }
  dialog.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button)return;
    if(button.dataset.exchangeView){view=button.dataset.exchangeView;render();}
    if(button.dataset.lot){units=Number(button.dataset.lot);render();}
    if(button.dataset.order)send({type:'exchangeOrder',crop:Number(button.dataset.crop),order:button.dataset.order,units});
  });
  return {render,message};
}
