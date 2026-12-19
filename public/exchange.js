import { exchangeLots, marketIntervalMs, crewNetWorth } from '/farm-config.js';

const codes = ['WHT', 'CRRT', 'TMTO', 'COTN'];
const digits = new Intl.NumberFormat('en');

function number(value){
  return digits.format(value);
}
function signed(value){
  return (value >= 0 ? '+' : '−') + number(Math.abs(value)) + ' CR';
}
function historyRows(book){
  const rows=[];
  const sides=new Map();
  const price=value=>value==null?'—':number(value)+' CR';
  function row(label,crop,units,buy,sell,profit){
    return `<tr><td>${label}</td><td>${codes[crop]}</td><td>${number(units)}</td><td>${price(buy)}</td><td>${price(sell)}</td><td>${profit==null?'—':signed(profit)}</td></tr>`;
  }
  for(const t of [...book.history].reverse()){
    if(t.action==='Long opened'||t.action==='Short opened'){
      sides.set(t.crop,t.action==='Long opened'?1:-1);
    }else if(t.action==='Shares sold'){
      rows.unshift(row('Shares',t.crop,t.units,t.price-t.profit/t.units,t.price,t.profit));
    }else if(t.action.startsWith('Futures')){
      const side=t.side??sides.get(t.crop);
      const entry=t.price-side*t.profit/t.units;
      rows.unshift(row(t.action,t.crop,t.units,side===1?entry:side===-1?t.price:null,
        side===1?t.price:side===-1?entry:null,t.profit));
      sides.delete(t.crop);
    }
  }
  book.positions.forEach(({shares,cost,future},crop)=>{
    if(shares)rows.unshift(row('Shares · open',crop,shares,cost/shares,null,null));
    if(future){
      const entry=future.entryValue/future.units;
      rows.unshift(row(future.side===1?'Long · open':'Short · open',crop,future.units,
        future.side===1?entry:null,future.side===-1?entry:null,null));
    }
  });
  return rows.join('');
}
function drawChart(canvas, prices, color){
  canvas.chartData={prices,color};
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
  if(canvas.hoverPosition!==undefined){
    const index=Math.round(canvas.hoverPosition*(prices.length-1));
    const [x,pointY]=points[index];
    ctx.strokeStyle='#eee6db';
    ctx.lineWidth=1;
    ctx.setLineDash([4,4]);
    ctx.beginPath();ctx.moveTo(x,top);ctx.lineTo(x,bottom);ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();ctx.arc(x,pointY,5,0,Math.PI*2);
    ctx.fillStyle=color;ctx.fill();
    const label=number(prices[index])+' CR';
    const textWidth=ctx.measureText(label).width;
    const boxWidth=textWidth+18;
    const boxX=Math.max(left,Math.min(right-boxWidth,x-boxWidth/2));
    ctx.fillStyle='#15121f';ctx.fillRect(boxX,top,boxWidth,26);
    ctx.strokeStyle=color;ctx.strokeRect(boxX,top,boxWidth,26);
    ctx.fillStyle='#fff4df';ctx.textAlign='center';
    ctx.fillText(label,boxX+boxWidth/2,top+13);
  }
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
    balance.textContent=`${number(credits)} CR · Net worth ${number(crewNetWorth(state))} CR`;
    dialog.querySelectorAll('[data-exchange-view]').forEach(button=>{
      button.setAttribute('aria-pressed',String(button.dataset.exchangeView===view));
    });
    const buttons=view==='history'?'':`<div class="exchange-lots" role="group" aria-label="Order size">${exchangeLots.map(size=>
      `<button type="button" class="outline" data-lot="${size}" aria-pressed="${size===units}">${number(size)} units</button>`).join('')}</div>`;
    const help=view==='futures'?'Longs gain when the quote rises. Shorts gain when it falls. Collateral is returned with gains or losses at settlement or when you close.':view==='shares'?'Buy and sell shares in the four crop markets. Shares are held separately from harvested crops.':'';
    const rows=view==='history'?historyRows(book):'';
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
      ? rows?`<table class="exchange-history"><thead><tr><th>Trade</th><th>Crop</th><th>Units</th><th>Purchase price</th><th>Sale price</th><th>Gain / loss</th></tr></thead><tbody>${rows}</tbody></table>`:'<p class="exchange-help">No trades yet.</p>'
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
  content.addEventListener('pointermove',event=>{
    const canvas=event.target.closest('canvas[data-chart]');
    if(!canvas?.chartData)return;
    const rect=canvas.getBoundingClientRect();
    const x=(event.clientX-rect.left)*canvas.width/rect.width;
    canvas.hoverPosition=Math.max(0,Math.min(1,(x-43)/(canvas.width-12-43)));
    drawChart(canvas,canvas.chartData.prices,canvas.chartData.color);
  });
  content.addEventListener('pointerout',event=>{
    const canvas=event.target.closest('canvas[data-chart]');
    if(!canvas?.chartData)return;
    delete canvas.hoverPosition;
    drawChart(canvas,canvas.chartData.prices,canvas.chartData.color);
  });
  dialog.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button)return;
    if(button.dataset.exchangeView){view=button.dataset.exchangeView;render();}
    if(button.dataset.lot){units=Number(button.dataset.lot);render();}
    if(button.dataset.order)send({type:'exchangeOrder',crop:Number(button.dataset.crop),order:button.dataset.order,units});
  });
  return {render,message};
}
