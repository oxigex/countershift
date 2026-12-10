#!/usr/bin/env node
'use strict';
// The 50 classic levels (5 districts of 10) + 5 treasure levels: the hardest puzzles the generator found,
// not the most. Each candidate must beat three players who do not think (always towards the berths; four
// moves of look-ahead; random presses within the limit) and is then ranked by measured difficulty
// (solution length, group changes, search effort, forced steps away from the berths). The wide boards are
// whole basins whose walls, gates and traps all work on one another; nothing is stitched from small ones.
//   node tools/elite-pick.js            writes levels.js and levels.json
const fs = require('fs'), path = require('path');
const E = require('../engine.js'), A = require('./analyze.js'), CP = require('./classic-pick.js');
const ROOT = path.join(__dirname, '..'), POOLS = path.join(__dirname, 'pools');

// Mechanics become eligible at a district boundary. The first board actually using
// the mechanic gets its tutorial card, even if it appears later in that district.
const SEGMENTS = [
  { from: 5, to: 10, allow: '' },
  { from: 11, to: 20, allow: 'GK', need: 'gate', tip: 'gate' },
  { from: 21, to: 25, allow: 'GKR', need: 'rot', tip: 'rot' },
  { from: 26, to: 30, allow: 'GKRS', need: 'split', tip: 'split' },
  { from: 31, to: 33, allow: 'GKRS^>v<', need: 'current', tip: 'current' },
  { from: 34, to: 36, allow: 'GKRS^>v<', long: true, need: 'long', tip: 'long' },
  { from: 37, to: 40, allow: 'GKRS^>v<*', long: true, need: 'mine', tip: 'mine' },
  { from: 41, to: 55, allow: 'GKRS^>v<*', long: true, shark: true, need: 'two' },
];
const { connected, obstacles, checkStep } = require('./progression');
const { rng, berthHidden } = require('./campaign');
const TH = require('./think');
const LESSONS = [[0, 'l1'], [1, 'l2'], [2, 'slip'], [10, 'groups']];
const D = c => CP.Dof(c.len, c.sw, c.effort, c.rise);

// Insert lanes inside the basin, translating starts and berths together. Never insert
// between the bow and stern of a long boat. Only ordinary walls can be added or removed.
// Spread the lanes with the fewest crossings on a shortest solution. Protect the cells
// used by that solution as the shoreline is rebuilt. All choices are re-solved afterwards.
function resize(lv,w,h,count,R,witness) {
  const grid=lv.grid.map(r=>[...r]), blocks=lv.blocks.map(b=>({...b}));
  const tracks=witness.map(track=>track.map(([x,y])=>[x,y]));
  const mapX=Array.from({length:lv.grid[0].length},(_,i)=>i), mapY=lv.grid.map((_,i)=>i);
  for (const [axis,size] of [['x',w],['y',h]]) {
    const horizontal=axis==='x', dim=horizontal?0:1, target='t'+axis;
    for (let old=horizontal?grid[0].length:grid.length; old<size; old++) {
      let best=Infinity,cut=0;
      for(let i=0;i<=old;i++) {
        if(blocks.some(b=>b.l===2 && [axis,target].some(k=>{
          const d=E.DIRS.indexOf(b.d), delta=horizontal?E.DX[d]:E.DY[d];
          return delta && Math.max(b[k],b[k]-delta)===i;
        }))) continue;
        let cost=R()*2+(i===0 || i===old ? 1.1 : 0);
        for(const track of tracks) for(let j=1;j<track.length;j++)
          if((track[j][dim]<i)!==(track[j-1][dim]<i)) cost++;
        if(cost<best){ best=cost;cut=i; }
      }
      if(!Number.isFinite(best)) return null;
      const map=horizontal?mapX:mapY;
      for(let j=0;j<map.length;j++) if(map[j]>=cut) map[j]++;
      for(const track of tracks) for(const pos of track) if(pos[dim]>=cut) pos[dim]++;
      for(const b of blocks) for(const k of [axis,target]) if(b[k]>=cut) b[k]++;
      if(horizontal) grid.forEach(row=>row.splice(cut,0,row[cut]==='#'?'#':'.'));
      else grid.splice(cut,0,grid[Math.min(cut,old-1)].map(ch=>ch==='#'?'#':'.'));
    }
  }
  const occupied=new Set(tracks.flat().map(([x,y])=>y*w+x));
  // Retain the stopping faces used on the seed route, including a former map edge
  // that has become an interior bank. Water still has to connect around those banks.
  const stops=new Set();
  for(const track of witness) for(const [x,y] of track) {
    for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const original=lv.grid[y+dy]?.[x+dx];
      if(original!==undefined && original!=='#') continue;
      const a=mapX[x]+dx,b=mapY[y]+dy;
      if(a<0 || b<0 || a>=w || b>=h || occupied.has(b*w+a)) continue;
      if(grid[b][a]==='.' || grid[b][a]==='#'){ grid[b][a]='#'; stops.add(b*w+a); }
    }
  }
  let diff=count-grid.flat().filter(c=>c!=='.').length;
  const spots=[];
  grid.forEach((row,y)=>row.forEach((ch,x)=>{
    if (!occupied.has(y*w+x) && !stops.has(y*w+x) && ch===(diff>0?'.':'#')) spots.push([x,y]);
  }));
  if (spots.length<Math.abs(diff)) return null;
  while(diff) {
    const [x,y]=spots.splice(Math.floor(R()*spots.length),1)[0];
    grid[y][x]=diff>0?'#':'.';
    diff-=Math.sign(diff);
  }
  return {grid:grid.map(row=>row.join('')),blocks};
}

function witnessTracks(level) {
  const L=E.parse(level);
  let s=E.initState(L);
  const result=E.solve(L,s,90000);
  if(result.status!=='solved') return null;
  const tracks=Array.from({length:L.n*2},()=>[]);
  function record(){
    for(let i=0;i<L.n;i++) for(const [j,p] of [[i,s[i]],[L.n+i,E.rear(L,s,i)]])
      if(p>=0) tracks[j].push([p%L.w,Math.floor(p/L.w)]);
  }
  record();
  for(const move of result.path){
    const [r,sg]=move;
    s=E.step(L,s,r,sg).s;
    record();
  }
  return tracks;
}

// Some seed berths stop working when lanes grow. Choose new berths only among positions
// reachable on the resized board, and run the same optimality and mechanic checks on them.
function targets(level,from,to,R) {
  const L=E.parse(level), G=A.explore(L,E.initState(L),from<37?5500:15000);
  if(!G) return [];
  const desired=8+(from-5+R()*(to-from+1))*.78;
  const ranked=[];
  for(let i=0;i<G.states.length;i++) {
    if(G.dist[i]<desired-8 || G.dist[i]>desired+12) continue;
    const s=G.states[i];
    if(level.blocks.some((b,j)=>!L.ferry[j] && (s[j]===G.states[0][j] || L.cells[s[j]]!==E.FLOOR))) continue;
    ranked.push([Math.abs(G.dist[i]-desired)+R()*6,i]);
  }
  ranked.sort((a,b)=>a[0]-b[0]);
  return ranked.slice(0,5).map(([,i])=>({...level,blocks:level.blocks.map((b,j)=>L.ferry[j]?b:{
    ...b,tx:G.states[i][j]%L.w,ty:Math.floor(G.states[i][j]/L.w)
  })}));
}

function routeCovers(g) {
  const L = E.parse(g.level);
  let state = E.initState(L);
  const xs = [], ys = [];
  function visit() {
    for(let i=0;i<L.n;i++) {
      if(L.ferry[i]) continue;
      for(const p of [state[i], E.rear(L,state,i)]) if(p>=0) {
        xs.push(p%L.w);
        ys.push(Math.floor(p/L.w));
      }
    }
  }
  visit();
  for(const move of g.solution) { state=E.step(L,state,...E.parseMove(move)).s; visit(); }
  return Math.max(...xs)-Math.min(...xs)+1 >= Math.ceil(L.w*2/3) &&
    Math.max(...ys)-Math.min(...ys)+1 >= Math.ceil(L.h*2/3);
}

const bands = [[5,10,6,6,3],[11,20,6,7,5],[21,25,7,7,7],[26,30,7,8,9],
    [31,33,8,8,11],[34,36,8,8,11],[37,40,8,9,13],[41,50,9,9,15],[51,54,9,10,17],[55,55,10,10,20]];

function makeLessons() {
  const lessons = require("./lessons.json"), out = [null];
  LESSONS.forEach(([k, tip], i) => {
    const l = lessons[k];
    const grid = i === 2 ? ['.....','.....','.....','....#','.....'] : l.grid;
    const level = { grid, blocks:l.blocks }, L = E.parse(level);
    const an = A.analyze(L,A.explore(L,E.initState(L),10000)), f = an.features;
    out.push({level, tip, solution:an.solution, len:an.len, limit:an.len+3,
      D:CP.Dof(an.len,f.switches,f.effort,f.rise), sw:f.switches, effort:f.effort, rise:f.rise, states:f.states});
  });
  return out;
}

function assess(level, len, from, cap) {
  if (berthHidden(level)) return null;
  const noWalls = {...level, grid:level.grid.map(row=>row.replace(/#/g,'.'))};
  const open = A.solveLen(noWalls,cap);
  if(open===len || open===-2) return null;
  const L=E.parse(level), graph=A.explore(L,E.initState(L),cap);
  if(!graph) return null;
  const an=A.analyze(L,graph);
  if(!an || an.len!==len || an.greedy || !an.movedAll) return null;
  const f=an.features, score=CP.Dof(len,f.switches,f.effort,f.rise);
  if(f.switches<Math.floor(from/8) || score<10+(from-5)*.28 ||
    A.tileProblems(level,len,cap).length) return null;
  const limit=CP.limitOf(len), H=Int32Array.from(graph.states,state=>TH.looks(L,state));
  if(TH.lookaheadWins(L,graph,H,4,2*limit)) return null;
  const random=len<16?TH.randomWin(L,graph,limit,rng(len*7919+graph.states.length)):0;
  if(random>(len<10?.03:.01)) return null;
  return {level,len,solution:an.solution,limit,D:score,sw:f.switches,effort:f.effort,
    rise:f.rise,states:f.states,random};
}

function variants(scratch, from) {
    const inputs=fs.readdirSync(scratch).sort().filter(f=>f.startsWith('band-'+from+'-') && !f.includes('variants'))
      .flatMap(f=>fs.readFileSync(path.join(scratch,f),'utf8').trim().split('\n').filter(Boolean).map(JSON.parse))
      .sort((a,b)=>b.D-a.D);
    const file=path.join(scratch,'band-'+from+'-variants.jsonl');
    fs.writeFileSync(file,'');
    for(const base of inputs){
      const L=E.parse(base.level);
      let state=E.initState(L);
      const states=[state];
      for(const move of base.solution){
        state=E.step(L,state,...E.parseMove(move)).s;
        states.push(state);
      }
      for(const skip of [1,3,6,10]){
        if(skip>=base.len-6) continue;
        const start=states[skip], level={grid:base.level.grid, blocks:base.level.blocks.map((b,i)=>({
          ...b,x:start[i]%L.w,y:Math.floor(start[i]/L.w),d:E.DIRS[start[i+L.n]],g:start[i+2*L.n]
        }))};
        if(!level.blocks.every(b=>level.grid[b.y][b.x]==='.')) continue;
        const g = assess(level, base.len-skip, from, 65000);
        if (!g) continue;
        fs.appendFileSync(file,JSON.stringify(g)+'\n');
      }
    }
}

function sample(scratch, bandIndex, seed) {
  const harvest = fs.readdirSync(POOLS).sort().filter(f => /^c\d+-\d+\.json$/.test(f))
    .flatMap(f => JSON.parse(fs.readFileSync(path.join(POOLS,f))).out);
  for(const c of harvest) c.signature=A.signature(c.level);
    const band = bands[bandIndex];
    const [from,to,w,h,count]=band;
    const seg=SEGMENTS.find(s=>from>=s.from && from<=s.to)||SEGMENTS.at(-1);
    const R=rng(from*9281+seed), seen=new Set();
    const eligible=harvest.filter(c=>CP.fits(c.level,seg) && !c.greedy && c.level.grid.length<=h &&
      c.level.grid[0].length<=w && (seg.need==='two' ? CP.pieces(c.level).size>=2 : !seg.need || CP.pieces(c.level).has(seg.need) ||
      ((seed===2 || seed===4) && CP.pieces(c.level).size>0)));
    const file=path.join(scratch,'band-'+from+'-'+seed+'.jsonl');
    fs.writeFileSync(file,'');
    let accepted=0;
    const focus=from===55 ? eligible.filter(c=>c.len>=48 && D(c)>=29 && (seed<7 || c.level.grid[0].length>=7)) : seed>=5 && from>=37 ? eligible.filter(c=>c.len>=39 && D(c)>=26) : eligible;
    const attempts=focus.map(c=>({c,rank:R()+.035*Math.abs(D(c)-(13+((from+to)/2-5)*.39))})).sort((a,b)=>a.rank-b.rank);
    for(let round=0;round<16;round++) for(const {c} of attempts){
      if(seen.has(c.signature)) continue;
      if(c.tracks===undefined) c.tracks=witnessTracks(c.level);
      if(!c.tracks) continue;
      const add=seed===4 && ['rot','split','current'].includes(seg.need) && !CP.pieces(c.level).has(seg.need);
      const basin=resize(c.level,w,h,count-(add?1:0),R,c.tracks);
      if(!basin || !connected(basin.grid)) continue;
      if(add) {
        const route=witnessTracks(basin);
        if(!route) continue;
        const reserved=new Set(basin.blocks.flatMap(b=>[b.y*w+b.x,b.ty*w+b.tx]));
        const choices=route.flat().filter(([x,y])=>basin.grid[y][x]==='.' && !reserved.has(y*w+x));
        if(!choices.length) continue;
        const [x,y]=choices[Math.floor(R()*choices.length)];
        const tile=seg.need==='rot'?'R':seg.need==='split'?'S':'^>v<'[Math.floor(R()*4)];
        basin.grid[y]=basin.grid[y].slice(0,x)+tile+basin.grid[y].slice(x+1);
      }
      for(const level of seed===3 ? [basin,...targets(basin,from,to,R)] : [basin]) {
      const cap=from===55?180000:from<30?8000:45000, len=A.solveLen(level,cap);
      if(len<Math.max(7,from*.44) || len>to*1.7+6) continue;
      const g = assess(level, len, from, cap);
      if (!g) continue;
      fs.appendFileSync(file,JSON.stringify(g)+'\n'); seen.add(c.signature);
      if(++accepted >= Math.max(20,(to-from+1)*10)) return;
      break;
      }
    }
    return;
  }
function assemble(scratch) {
  const out=makeLessons();
  // Find a complete chain before committing any choice. Cheap early boards must leave
  // enough headroom for the next mechanic, including when its tutorial card appears.
  let paths=[{rows:[],len:out.at(-1).len,D:out.at(-1).D,cost:0}];
  for(const [from,to] of bands){
    const data=fs.readdirSync(scratch).sort().filter(f=>f.startsWith('band-'+from+'-'))
      .flatMap(f=>fs.readFileSync(path.join(scratch,f),'utf8').trim().split('\n').filter(Boolean).map(JSON.parse));
    const distinct=new Map(data.filter(g=>from<11 || routeCovers(g)).map(g=>[A.signature(g.level),g]));
    for(const g of distinct.values()) { g.layoutKey=g.level.grid.join('/'); g.routeKey=g.solution.join(','); g.walls=g.layoutKey.split('#').length-1; }
    for(let n=from;n<=to;n++){
      const next=[];
      for(const g of distinct.values()){
        const intro=SEGMENTS.find(s=>s.from===from && s.tip);
        const teaches=!!intro && CP.pieces(g.level).has(intro.need);
        const cheapest=new Map();
        for(const prev of paths){
          if(prev.D>=g.D || prev.len>g.len || prev.rows.at(-1)?.walls>g.walls || prev.rows.some(x=>x.layoutKey===g.layoutKey || x.routeKey===g.routeKey)) continue;
          const taught=!intro || teaches || (n>from && prev.taught);
          if(n===to && !taught) continue;
          const prior=cheapest.get(taught);
          if(!prior || prev.cost<prior.cost) cheapest.set(taught,prev);
        }
        for(const [taught,prev] of cheapest) next.push({rows:[...prev.rows,g],len:g.len,D:g.D,taught,
          cost:prev.cost+Math.abs(g.D-(13+(n-5)*.39))+.16*Math.abs(g.len-(8+(n-5)*.86))});
      }
      if(!next.length) throw Error('No complete chain at '+n+' from '+data.length+' samples');
      paths=next;
    }
  }
  const best=paths.sort((a,b)=>a.cost-b.cost)[0];
  for(const [i,g] of best.rows.entries()){
    const seg=SEGMENTS.find(s=>s.from<=i+5 && s.to>=i+5);
    if(seg?.tip && CP.pieces(g.level).has(seg.need) && !out.some(row=>row?.tip===seg.tip)) g.tip=seg.tip;
    out.push(g);
  }
  out.slice(1).forEach((g,i,all)=>{
    const row = v => ({grid:v.level.grid,len:v.len,difficulty:v.D,id:i+1});
    checkStep(i && row(all[i-1]),row(g));
  });
  const levels = out.slice(1).map((g, i) => {
    const o = { id: i + 1, grid: g.level.grid, blocks: g.level.blocks, solution: g.solution, len: g.len, limit: g.limit };
    if (g.tip) o.tip = g.tip;
    return { o, g };
  });
  for (let c = 0; c < 5; c++) levels.slice(c * 10, c * 10 + 9).filter(x => !x.o.tip).sort((a, b) => b.g.D - a.g.D).slice(0, 1).forEach(x => { x.o.hard = 1; });
  fs.writeFileSync(path.join(ROOT, 'levels.js'), '// Generated by tools/elite-pick.js — do not edit.\nwindow.LEVELS = [\n' + levels.map(x => JSON.stringify(x.o)).join(',\n') + '\n];\n');
  fs.writeFileSync(path.join(ROOT, 'levels.json'), '[\n' + levels.map(({ o, g }) => JSON.stringify({ ...o, optimal: true, features: { len: g.len, switches: g.sw, effort: g.effort, rise: g.rise, states: g.states, random: g.random, D: +(g.D || 0).toFixed(2) } })).join(',\n') + '\n]\n');
  const report = levels.map(({ o, g }) => `${String(o.id).padStart(3)}  ${o.grid[0].length}x${o.grid.length}  moves ${String(g.len).padStart(3)} (limit ${o.limit})  changes ${g.sw ?? '-'}  effort ${String(g.effort ?? '-').padStart(7)}  states ${g.states ?? '-'}  D ${(g.D || 0).toFixed(1)}  ${[...CP.pieces(g.level)].join(' ')}${o.tip ? '  [' + o.tip + ']' : ''}`);
  fs.writeFileSync(path.join(__dirname, 'elite-report.txt'), report.join('\n') + '\n');
  process.stdout.write(report.join('\n') + '\n');
}
// Keep verified incumbent boards in the candidate set. This lets an incremental
// harvest improve individual slots without losing a rare late-game mechanic.
function build() {
  const scratch=fs.mkdtempSync(path.join(require('os').tmpdir(),'countershift-'));
  try {
    const prior=JSON.parse(fs.readFileSync(path.join(ROOT,'levels.json'),'utf8'));
    for(const [from,to,w,h,count] of bands) {
      const rows=[];
      for(const lv of prior.slice(from-1,to)) {
        if(lv.grid.length!==h || lv.grid[0].length!==w || obstacles(lv.grid)!==count || !connected(lv.grid)) continue;
        const seg=SEGMENTS.find(s=>from>=s.from && from<=s.to);
        if(!CP.fits(lv,seg) || (seg.need==='two' && CP.pieces(lv).size<2)) continue;
        const verified=assess({grid:lv.grid,blocks:lv.blocks},lv.len,from,200000);
        if(verified) rows.push(JSON.stringify(verified));
      }
      fs.writeFileSync(path.join(scratch,'band-'+from+'-verified.jsonl'),rows.join('\n'));
    }
    for(const seed of [0,2,4,5,3,7,8]) {
      for(let i=0;i<bands.length;i++) sample(scratch,i,seed);
      try { assemble(scratch); return; }
      catch(err) {
        if(!err.message.startsWith('No complete chain')) throw err;
        for(const [from] of bands) if(from>=21) variants(scratch,from);
        try { assemble(scratch); return; } catch(next) {
          if(!next.message.startsWith('No complete chain') || seed===8) throw next;
        }
      }
    }
  } finally { fs.rmSync(scratch,{recursive:true,force:true}); }
}

if (require.main===module) {
  const [command,scratch,band,seed]=process.argv.slice(2);
  if(command==='--sample') sample(scratch,Number(band),Number(seed||0));
  else if(command==='--assemble') assemble(scratch);
  else if(command==='--variants') variants(scratch,Number(band));
  else build();
}
