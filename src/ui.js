/* ===== 画面 ===== */
(function(){
var MS=window.MS, $=function(s){return document.querySelector(s);}, el=function(t,a,h){ var e=document.createElement(t); if(a) for(var k in a){ if(k==='class') e.className=a[k]; else if(k==='html') e.innerHTML=a[k]; else e.setAttribute(k,a[k]); } if(h!==undefined) e.textContent=h; return e; };
var st=null, res=null, cur=0, manualW=null, pinned=null, vendor='both', snrRef=1, lastSeq=null;
var closedG={}; try{ closedG=JSON.parse(localStorage.getItem('mrisimClosedGroups')||'{}')||{}; }catch(e){ closedG={}; }
var defPcache={key:null,p:null};
function vlist(){ var nm={sie:'Siemens',can:'Canon',ge:'GE',phi:'Philips',fuji:'Fujifilm',uih:'United Imaging'}; var order=['sie','can','ge','phi','fuji','uih']; return order.filter(function(k){ return k==='sie'||k==='can'||(MS.SEQS[0]&&MS.SEQS[0][k]!==undefined); }).map(function(k){ return [k,nm[k]]; }); }
if(MS.PUBLIC){ ['ge','phi','fuji','uih'].forEach(function(k){ MS.SEQS.forEach(function(s){ if(s[k+'C']==='x'){ s[k]='—'; s[k+'C']='—'; } }); (MS.VOPT_NAMES||[]).forEach(function(r){ if(r[k]&&r[k][1]==='x') r[k]=null; }); }); }

var LOG={tr:1,te:1,ti:1,ti2:1,bw:1,trs:1,pld:1,nx:1,ny:1,npart:1,etl:1,fov:1,thk:1,nex:1,venc:1,bbti:1,navg:1,nvol:1,ndir:1,esp:1};
var ROMAN={brain:'頭部',chest:'胸部',abd:'上腹部',pelvis:'骨盤',msk:'骨軟部'};
/* ---------- ワーカー ---------- */
var worker=null, busy=false, queued=null, jobId=0, wsrc=null;
try{ var src=$('#engine-src').textContent; wsrc='self.window=self;\n'+src+'\n;self.onmessage=function(e){ var r; if(e.data.type===\'opt\'){ try{ r=MS.optimize(e.data.st,e.data.goal,e.data.opt); }catch(err){ self.postMessage({id:e.data.id,err:String(err&&err.stack||err)}); return; } self.postMessage({id:e.data.id,r:r}); return; } if(e.data.type===\'probe\'){ try{ r=MS.probe(e.data.st,e.data.spec); }catch(err){ self.postMessage({id:e.data.id,err:String(err&&err.stack||err)}); return; } self.postMessage({id:e.data.id,r:r}); return; } try{ r=MS.run(e.data.st); }catch(err){ self.postMessage({id:e.data.id,err:String(err&&err.stack||err)}); return; } var pk=MS.pack(r); self.postMessage({id:e.data.id,r:pk},pk.tx); };';
  worker=new Worker(URL.createObjectURL(new Blob([wsrc],{type:'text/javascript'})));
  worker.onmessage=function(e){ busy=false; if(e.data.err){ setBusy('エラー: '+e.data.err.split('\n')[0]); console.error(e.data.err); } else { prevRes=res; fresh=true; show(e.data.r); } if(queued){ var q=queued; queued=null; go(q); } else setBusy(false); };
  worker.onerror=function(){ worker=null; busy=false; };
}catch(e){ worker=null; }
function go(s){ if(busy){ queued=s; return; } if(!res) reserveBoxes(); busy=true; setBusy(true); var snap=JSON.parse(JSON.stringify(s));
  if(worker){ worker.postMessage({id:++jobId,st:snap}); if(pworker&&!pworker._warm){ pworker._warm=1; try{ pworker.postMessage({type:'probe',id:-1,st:snap,spec:{mode:'curve',xk:'te',out:0,xs:[],xd:{},vx:0}}); }catch(e){} } /* グラフ用の計算を画像と並行して温めておく（最初のグラフを早く） */ }
  else setTimeout(function(){ try{ prevRes=res; fresh=true; show(MS.pack(MS.run(snap))); }catch(err){ setBusy('エラー: '+err); console.error(err); } busy=false; if(queued){ var q=queued; queued=null; go(q); } else setBusy(false); },10); }
var fresh=false, lateT=null, shown1=false, sbTemp=false;
/* 「計算中…」は 0.35 秒以上かかったときだけ、場所を取らずに出す（短い計算で点滅しないように） */
var busyT=null; function setBusy(v){ var b=$('#busy'); if(!b) return; clearTimeout(busyT); if(v===true){ document.body.classList.add('computing'); /* 薄くするのは CSS で 0.5 秒遅らせる（短い計算では見えない） */ busyT=setTimeout(function(){ b.textContent='計算中…'; b.classList.add('on'); },350); } else if(v){ b.textContent=v; b.classList.add('on'); } else { b.classList.remove('on'); document.body.classList.remove('computing'); } }
var tmr=null; function schedule(){ if(mode==='mission'&&mrec&&!mrec.solved) mrec.changes++; if(tmr) return; /* 動かし続けても約 90ms ごとに計算する（止めるまで待たない） */ tmr=setTimeout(function(){ tmr=null; go(st); },90); }

/* ---------- 部位・病変 ---------- */
function buildPhantomSel(){ var box=$('#phantoms'); box.innerHTML=''; var used={};
  /* PC：部位は1行のプルダウンでも選べる（見出しの高さを抑えるため） */
  var ps=el('select',{id:'phsel','aria-label':'部位'}); (MS.PH_GROUPS||[]).forEach(function(g){ var og=el('optgroup',{label:g[0]}); g[1].forEach(function(k){ if(!MS.PHANTOMS[k]) return; og.appendChild(el('option',{value:k},MS.PHANTOMS[k].n)); }); if(og.children.length) ps.appendChild(og); });
  Object.keys(MS.PHANTOMS).forEach(function(k){ if(!ps.querySelector('option[value="'+k+'"]')) ps.appendChild(el('option',{value:k},MS.PHANTOMS[k].n)); }); if(st) ps.value=st.phantom; ps.onchange=function(){ if(mode==='mission') quitMission(true); newState(ps.value, st.seq); };
  var pl=el('label',{class:'phsel'}); pl.appendChild(el('span',{},'部位')); pl.appendChild(ps); box.appendChild(pl);
  function chip(k){ used[k]=1; var nm=MS.PHANTOMS[k].n; var b=el('button',{type:'button',class:'chipbtn','aria-pressed':String(!!st&&st.phantom===k),title:nm},nm); b.onclick=function(){ if(mode==='mission') quitMission(true); newState(k, st.seq); }; return b; }
  (MS.PH_GROUPS||[]).forEach(function(g){ var ks=g[1].filter(function(k){ return MS.PHANTOMS[k]; }); if(!ks.length) return; var row=el('div',{class:'phrow'}); row.appendChild(el('span',{class:'phlab'},g[0])); ks.forEach(function(k){ row.appendChild(chip(k)); }); box.appendChild(row); });
  var rest=Object.keys(MS.PHANTOMS).filter(function(k){ return !used[k]; }); if(rest.length){ var row=el('div',{class:'phrow'}); row.appendChild(el('span',{class:'phlab'},'その他')); rest.forEach(function(k){ row.appendChild(chip(k)); }); box.appendChild(row); } }
function buildLesions(){ var box=$('#les'); box.innerHTML=''; var ph=MS.PHANTOMS[st.phantom];
  box.appendChild(el('span',{class:'sim-control',style:'width:100%;margin-bottom:-2px'},'病変（重ねて表示）'));
  ph.les(st.popt).forEach(function(L){ var lb=el('label',{class:'chk'}); var c=el('input',{type:'checkbox'}); c.checked=!!st.les[L.id]; c.onchange=function(){ st.les[L.id]=c.checked; buildLesions(); schedule(); }; lb.appendChild(c); lb.appendChild(document.createTextNode(L.n)); box.appendChild(lb);
    });
  var po=$('#popts'); po.innerHTML='';
  if(st.les.hem) po.appendChild(sel('血腫の病期',MS.HEM_STAGES.map(function(h){return [h.id,h.n];}),function(){return st.hemStage;},function(v){st.hemStage=v;}));
  (ph.opts||[]).forEach(function(o){ if(o.choices){ var d=sel(o.n,o.choices,function(){return st.popt[o.id];},function(v){ st.popt[o.id]=v; st.les={}; buildLesions(); }); po.appendChild(d); }
    else { var lb=el('label',{class:'chk'}); var c=el('input',{type:'checkbox'}); c.checked=!!st.popt[o.id]; c.onchange=function(){ st.popt[o.id]=c.checked; schedule(); }; lb.appendChild(c); lb.appendChild(document.createTextNode(o.n)); po.appendChild(lb); } });
  if(ph.region==='abd'){ [['liverFF','背景肝 脂肪分率','%',0,50,1],['liverIron','背景肝 鉄（ΔR2*）','s⁻¹',0,800,10],['liverKpa','肝の硬さ（MRE）','kPa',1,10,0.1]].forEach(function(a){ po.appendChild(numRow(a[0],a[1],a[2],a[3],a[4],a[5],function(){return st[a[0]];},function(v){st[a[0]]=v;})); }); }
}
/* ---------- シーケンス一覧 ---------- */
function vname(s){ if(vendor==='sie') return s.sie; if(vendor==='can') return s.can; if(vendor==='gen') return s.gen; return s.sie+' ／ '+s.can; }
function buildSeqList(){ var box=$('#navigation'), q=($('#seqq').value||'').toLowerCase(); box.innerHTML='';
  function nb(label,small,active,fn){ var b=el('button',{type:'button',class:'nav-btn'+(active?' active':'')}); b.appendChild(document.createTextNode(label)); if(small) b.appendChild(el('small',{},small)); b.onclick=function(){ fn(); closeMenu(); if(sbTemp){ sbTemp=false; var t=$('#sbtog'); if(t&&document.body.classList.contains('sbhide')===false) t.click(); } }; if(active) b.setAttribute('aria-current','page'); return b; }
  if(!q){ var sw=el('div',{class:'modesw',role:'group','aria-label':'モードの切り替え'}); var cm=view==='sim'?mode:'';
    var svN=Object.keys(solvedSet()).length; [['learn','勉強用'],['mission','課題'],['expert','エキスパート']].forEach(function(m){ var b=el('button',{type:'button',class:cm===m[0]?'on':'','aria-pressed':String(cm===m[0]),title:m[0]==='mission'?'まだクリアしていない課題から始めます':''},m[1]); if(m[0]==='mission'&&MS.MISSIONS) b.appendChild(el('small',{class:'swn'},' '+svN+'/'+MS.MISSIONS.length)); b.onclick=function(){ goMode(m[0]); closeMenu(); }; sw.appendChild(b); });
    box.appendChild(sw);
    box.appendChild(el('div',{class:'nav-group'},'はじめに')); box.appendChild(nb('このツールの使い方','',view==='about',function(){ setView('about'); }));
    box.appendChild(el('div',{class:'nav-group'},'勉強用（よく使うシーケンス）'));
    MS.LEARN.forEach(function(L){ var s=MS.SEQ[L.seq]; box.appendChild(nb(s.n,'',view==='sim'&&mode==='learn'&&st&&st.seq===L.seq,function(){ setView('sim'); startLearn(L.seq); })); });
    if(MS.MISSIONS){ var sv=solvedSet(); box.appendChild(el('div',{class:'nav-group'},'課題（自動判定）'));
      (MS.MISSION_LEVELS||[]).forEach(function(lv){ var ms=MS.MISSIONS.filter(function(M){ return M.lv===lv; }); if(!ms.length) return; var done=ms.filter(function(M){ return sv[M.id]; }).length;
        var open=openLv[lv]!=null?openLv[lv]:(mode==='mission'&&mission?mission.lv===lv:lv===MS.MISSION_LEVELS[0]);
        var h=el('button',{type:'button',class:'nav-lv'+(open?' open':''),'aria-expanded':String(open)}); h.appendChild(el('span',{class:'chev','aria-hidden':'true'})); h.appendChild(document.createTextNode(LVN[lv]||lv)); h.appendChild(el('small',{},done+'/'+ms.length)); h.onclick=function(){ openLv[lv]=!open; buildSeqList(); }; box.appendChild(h);
        if(open) ms.forEach(function(M){ box.appendChild(nb((sv[M.id]?'✓ ':'')+(M.art?'⚠ ':'')+M.title,'',view==='sim'&&mode==='mission'&&mission&&mission.id===M.id,function(){ setView('sim'); startMission(M.id); })); }); }); }
    box.appendChild(el('div',{class:'nav-group'},'資料')); box.appendChild(nb('名称対応表','メーカー別',view==='names',function(){ setView('names'); })); box.appendChild(nb('組織パラメータ','T1・T2・文献',view==='tissue',function(){ setView('tissue'); }));
    box.appendChild(el('div',{class:'nav-group',style:'color:#fff;font-weight:700;margin-top:26px'},'エキスパート用（全 '+MS.SEQS.length+' シーケンス）')); }
  var hit=0;
  MS.CATS.forEach(function(c){ var items=MS.SEQS.filter(function(s){ return s.cat===c[0] && (!q || (s.n+s.gen+s.sie+s.can+(s.ge||'')+(s.phi||'')+(s.fuji||'')+(s.uih||'')+s.d).toLowerCase().indexOf(q)>=0); }); if(!items.length) return; hit+=items.length;
    box.appendChild(el('div',{class:'nav-group'},c[1])); items.forEach(function(s){ box.appendChild(nb(s.n,'',view==='sim'&&mode==='expert'&&st&&st.seq===s.id,function(){ setView('sim'); endAttempt(); mode='expert'; newState(st.phantom,s.id,true); setHash('expert'); })); }); });
  if(q && !hit) box.appendChild(el('div',{class:'nav-group'},'該当なし')); }
/* モードの切り替え（サイドバー上部） */
function goMode(m){ setView('sim');
  if(m==='learn'){ if(mode!=='learn') startLearn(MS.LEARN[0].seq); setHash('learn'); return; }
  if(m==='mission'){ var sv=solvedSet(); if(!(mode==='mission'&&mission&&!sv[mission.id])){ var M=firstUnsolved(); if(!M){ M=MS.MISSIONS[0]; toast('すべての課題をクリアしています。1 題目から復習できます'); } startMission(M.id); } setHash('mission'); return; }
  if(mode!=='expert'){ endAttempt(); mode='expert'; newState(st?st.phantom:'head',(st&&MS.SEQ[st.seq])?st.seq:'fse_t2',true); } setHash('expert'); }

/* まだクリアしていない最初の課題（いまのレベルから先を優先し、なければ最初から） */
function firstUnsolved(){ var sv=solvedSet(), L=MS.MISSION_LEVELS||[], cl=(mission&&mission.lv)||null, ms=MS.MISSIONS.filter(function(x){ return !sv[x.id]; }); if(!ms.length) return null;
  if(cl){ var from=L.indexOf(cl), after=ms.filter(function(x){ return L.indexOf(x.lv)>=from; }); if(after.length) return after[0]; } return ms[0]; }

function setHash(h){ try{ history.replaceState(null,'','#'+h); }catch(e){} }
function startLearn(seq){ endAttempt(); var L=MS.LEARN_MAP[seq]; mode='learn'; st=MS.defaultState(L.ph,seq,null); st.B0=B0pref; st.les={}; if(L.popt) Object.keys(L.popt).forEach(function(k){ st.popt[k]=L.popt[k]; }); (L.les||[]).forEach(function(k){ st.les[k]=true; }); if(L.agent){ st.agent=L.agent; st.cphase=L.cphase||0; }
  chart.mode='curve'; chart.xk=L.x; chart.metric=L.m; chart.A=L.A; chart.B=L.B; chart.hide={}; chart.follow=true; lastChanged=null; prevRes=null; manualW=null; cur=(seq==='dwi')?1:0; snrRef=null; refInfo();
  buildPhantomSel(); buildSys(); buildLesions(); buildSeqList(); buildParams(); seqCard(); schedule(); setHash('learn'); toWorkspaceNow(); }
function learnSide(){ var ls=$('#lside'); if(!ls) return; var L=mode==='learn'?MS.LEARN_MAP[st.seq]:null; var on=!!L&&document.body.classList.contains('wsfull')&&!document.body.classList.contains('mob'); if(!on){ ls.hidden=true; return; } var sig=st.seq; if(ls.dataset.sig!==sig){ ls.dataset.sig=sig; ls.innerHTML=''; ls.appendChild(el('h3',{},'学習のポイント')); ls.appendChild(el('p',{},L.goal)); var ul=el('ul',{}); L.pts.forEach(function(t){ ul.appendChild(el('li',{},t)); }); ls.appendChild(ul); } ls.hidden=false; var sc=ls.closest('.sim-card'); if(sc&&sc.scrollHeight>sc.clientHeight+1) ls.hidden=true; /* 収まるときだけ（パラメータ欄をスクロールさせない） */ }
function learnCard(){ var box=$('#learncard'); try{ learnSide(); }catch(e){} if(mode==='mission'&&mission){ missionCard(box); return; } mstatHide(); placeMissionBar(); var L=mode==='learn'?MS.LEARN_MAP[st.seq]:null; $('#protop').classList.toggle('one',!L); if(!L){ box.hidden=true; return; } box.hidden=false; box.innerHTML='';
  box.appendChild(el('h2',{},'学習のポイント')); box.appendChild(el('p',{},L.goal)); var ul=el('ul',{style:'font-size:14px'}); L.pts.forEach(function(t){ ul.appendChild(el('li',{},t)); }); var dp=el('details',{class:'lpts'}); if(!document.body.classList.contains('mob')) dp.open=true; dp.appendChild(el('summary',{},'くわしいポイント（'+L.pts.length+'）')); dp.appendChild(ul); /* スマホでは閉じておき、スライダーを近くに */
  var pr=el('div',{class:'sim-presets'}); L.pre.forEach(function(x){ var b=el('button',{type:'button'},x[0]); b.onclick=function(){ Object.keys(x[1]).forEach(function(k){ st.p[k]=x[1][k]; lastChanged=k; }); if(x[2]) Object.keys(x[2]).forEach(function(k){ st[k]=x[2][k]; }); buildParams(); schedule(); }; pr.appendChild(b); }); box.appendChild(pr); box.appendChild(dp);
  var sw=el('p',{class:'sim-note',style:'margin-top:14px'}); var a=el('button',{type:'button',class:'quiet-link',style:'border:0;background:none;color:var(--rt-link);text-decoration:underline;padding:0;font-size:12px'},'エキスパート用で同じシーケンスを開く（すべてのパラメータ）'); a.onclick=function(){ mode='expert'; buildSeqList(); buildParams(); seqCard(); setHash('expert'); schedule(); }; sw.appendChild(document.createTextNode('もっと細かく調べたいとき：')); sw.appendChild(a); box.appendChild(sw); }
function vname(s){ if(vendor==='sie') return s.sie; if(vendor==='can') return s.can; if(vendor==='gen') return s.gen; return s.sie===s.can? s.sie : s.sie+'／'+s.can; }
var view='sim';
function setView(v){ view=v; document.querySelectorAll('.view').forEach(function(m){ m.hidden=(m.id!=='v-'+v); }); document.body.classList.toggle('simview',v==='sim'); buildSeqList(); if(!(v==='sim'&&document.body.classList.contains('wsfull')&&MQW&&MQW.matches)) window.scrollTo({top:0,behavior:'instant'}); if(v==='sim'&&res) show(res); if(v==='sim') toWorkspaceNow(); }
function closeMenu(){ $('#sidebar').classList.remove('open'); $('#shade').classList.remove('visible'); $('#menu').setAttribute('aria-expanded','false'); }
/* ---------- パラメータ ---------- */
function visibleParams(sq){ var p=st.p, keys=['fov','pfov','nx','ny','thk']; if(sq.dim==='3D') keys.push('npart','sos'); else keys.push('gap','nsl'); keys.push('pos','nex');
  Object.keys(sq.p).forEach(function(k){ if(keys.indexOf(k)<0 && MS.PDEF[k]) keys.push(k); });
  if(sq.k==='mrs') keys=['tr','te','navg','vox'];
  if(sq.k!=='mrs'){ keys.push('pf'); if(sq.dim==='3D') keys.push('pfz'); if(st.pimode!=='off'){ keys.push('r'); if(sq.dim==='3D') keys.push('rz'); } if(sq.dim!=='3D' && /dwi|dti|bold|dsc|fse|ir|se/.test(sq.k)) keys.push('sms'); keys.push('cs'); }
  keys.forEach(function(k){ if(p[k]===undefined){ var d=MS.PDEF[k]; p[k]=k==='sos'?0:(k==='pfz'||k==='pf'?1:(k==='rz'||k==='r'||k==='sms'||k==='cs'?1:d.min)); } });
  return keys; }
function numRow(id,name,unit,min,max,step,get,set,tip,logm){ var lb=el('label',{class:'sim-control','data-k':id}); var nm=el('span',{class:'nm'+(name.length<=9?' nw1':'')}); if(tip&&name.length>1){ var cut_=(/[A-Za-z0-9)]$/.test(name)&&name.lastIndexOf(' ')>0)? name.lastIndexOf(' ')+1 : name.length-1; /* 英語は最後の単語ごと「?」とつなげる（単語の途中で折り返さない） */ nm.appendChild(document.createTextNode(name.slice(0,cut_))); var nw=el('span',{class:'nw'}); nw.appendChild(document.createTextNode(name.slice(cut_))); nw.appendChild(el('span',{class:'q',title:tip},'?')); nm.appendChild(nw); /* 「?」だけが次の行に落ちないように */ } else { nm.appendChild(document.createTextNode(name)); if(tip) nm.appendChild(el('span',{class:'q',title:tip},'?')); } lb.appendChild(nm);
  var right=el('span',{class:'val'}); var n=el('input',{type:'number',min:min,max:max,step:step||'any','aria-label':name}); n.value=fmtv(get()); right.appendChild(n); if(unit) right.appendChild(el('small',{},unit)); lb.appendChild(right);
  var r=el('input',{type:'range',min:0,max:1000,step:1,'aria-label':name+'（スライダー）'}); function toPos(v){ if(logm&&min>0) return 1000*Math.log(v/min)/Math.log(max/min); return 1000*(v-min)/(max-min); } function fromPos(x){ var v= (logm&&min>0)? min*Math.pow(max/min,x/1000) : min+(max-min)*x/1000; if(step) v=Math.round(v/step)*step; return +v.toFixed(4); }
  r.value=toPos(get()); lb.appendChild(r);
  r.oninput=function(){ var v=fromPos(+r.value); n.value=fmtv(v); set(v); lastChanged=id; if(id===chart.xk||(chart.mode==='map'&&id===chart.yk)) cursorOnly(); schedule(); };
  n.onchange=function(){ var v=Math.max(min,Math.min(max,+n.value)); if(isNaN(v)) return; n.value=fmtv(v); r.value=toPos(v); set(v); lastChanged=id; if(id===chart.xk||(chart.mode==='map'&&id===chart.yk)) cursorOnly(); schedule(); };
  return lb; }
function fmtv(v){ return Math.abs(v)>=100? Math.round(v*10)/10 : Math.round(v*1000)/1000; }
function sel(name,opts,get,set,tip){ var d=el('label',{class:'sim-control'}); d.appendChild(document.createTextNode(name)); if(tip) d.appendChild(el('span',{class:'q',title:tip},'?')); var s=el('select'); opts.forEach(function(o){ var op=el('option',{value:o[0]},o[1]); if(String(get())===String(o[0])) op.selected=true; s.appendChild(op); }); s.onchange=function(){ set(s.value); schedule(); if(s.dataset.rebuild) buildParams(); }; d.appendChild(s); d.s=s; return d; }
function tagK(k,e){ e.setAttribute('data-k',k); return e; }
function chk(name,get,set,tip){ var lb=el('label',{class:'chk'}); if(tip) lb.title=tip; var c=el('input',{type:'checkbox'}); c.checked=!!get(); c.onchange=function(){ set(c.checked); schedule(); }; lb.appendChild(c); lb.appendChild(document.createTextNode(name)); return lb; }
function buildParams(){ buildParams0(); grpCounts(); grpBadges(); markMissionKeys(); try{ unitHints(); }catch(e){} try{ learnSide(); }catch(e){} }
function buildParams0(){ var sq=MS.SEQ[st.seq], box=$('#params'); box.innerHTML=''; var keys=visibleParams(sq);
  function grp(title){ var c0=!!closedG[title]; var sec=el('div',{class:'pgrp'+(c0?' closed':''),'data-t':title}); var h=el('button',{type:'button',class:'grp','aria-expanded':String(!c0)});
    h.appendChild(el('span',{class:'chev','aria-hidden':'true'})); h.appendChild(document.createTextNode(title)); var cn=el('span',{class:'gcnt'}); h.appendChild(cn); h.appendChild(el('span',{class:'gbadge',title:'既定値から変えたパラメータの数'}));
    h.onclick=function(){ setClosed(sec,!sec.classList.contains('closed')); saveClosed(); };
    sec.appendChild(h); var g=el('div',{class:'sim-controls'}); sec.appendChild(g); box.appendChild(sec); return g; }
  learnCard();
  if(mode==='learn' && MS.LEARN_MAP[st.seq]){ var L=MS.LEARN_MAP[st.seq];
    function addK(gg,k){ var d=MS.PDEF[k]; if(k==='bvals'){ var lb=el('label',{class:'sim-control','data-k':'bvals'}); lb.appendChild(document.createTextNode(d.n)); lb.appendChild(el('span',{class:'q',title:d.tip},'?')); var t=el('input',{type:'text',value:st.p.bvals}); t.onchange=function(){ st.p.bvals=t.value; lastChanged='b'; schedule(); }; lb.appendChild(t); gg.appendChild(lb); return; } gg.appendChild(numRow(k,d.n,d.u,d.min,d.max,d.step,function(){return st.p[k];},function(v){st.p[k]=v;},d.tip,!!LOG[k])); }
    var g1=grp('コントラストを決めるパラメータ'); L.p.forEach(function(k){ addK(g1,k); });
    (L.o||[]).forEach(function(o){ if(o==='fs') g1.appendChild(sel('脂肪抑制',[['none','なし'],['chess','化学シフト選択（Fat Sat）'],['spair','SPAIR'],['we','水選択励起']],function(){return st.fs;},function(v){st.fs=v;}));
      if(o==='agent'){ g1.appendChild(sel('造影の時相',MS.GBCA.eca.phases.map(function(n,i){return [i,n];}),function(){return st.cphase;},function(v){ st.agent='eca'; st.cphase=+v; })); } });
    var g2=grp('分解能・SNR・撮像時間'); MS.LEARN_COMMON.forEach(function(k){ addK(g2,k); });
    var g3=grp('撮像の工夫'); g3.appendChild(sel('呼吸',[['none','なし（自由呼吸）'],['bh','息止め'],['trig','呼吸同期']],function(){return st.resp;},function(v){st.resp=v;}));
    return; }
  MS.GROUPS.forEach(function(g){ var ks=keys.filter(function(k){ return MS.PDEF[k].g===g[0]; }); if(!ks.length) return; var det=grp(g[1]);
    ks.forEach(function(k){ var d=MS.PDEF[k]; if(k==='bvals'){ var lb=el('label',{class:'sim-control','data-k':'bvals'}); lb.appendChild(document.createTextNode(d.n)); var t=el('input',{type:'text',value:st.p.bvals}); t.onchange=function(){ st.p.bvals=t.value; lastChanged='b'; schedule(); }; lb.appendChild(t); det.appendChild(lb); return; }
      det.appendChild(numRow(k,d.n,d.u,d.min,d.max,d.step,function(){return st.p[k];},function(v){st.p[k]=v;},d.tip,!!LOG[k])); });
    if(g[0]==='acc'){ det.appendChild(sel('並列画像',[['off','なし'],['grappa','k空間法（GRAPPA）'],['sense','画像空間法（mSENSE／SPEEDER）']],function(){return st.pimode;},function(v){ st.pimode=v; buildParams(); },'Siemens: iPAT（GRAPPA／mSENSE）、Canon: SPEEDER'));
      if(sq.dim==='3D') det.appendChild(chk('CAIPIRINHA 型サンプリング（3D）',function(){return st.caipi;},function(v){st.caipi=v;},'g因子を下げる'));
      det.appendChild(sel('深層学習再構成',[[0,'なし'],[1,'弱'],[2,'中'],[3,'強']],function(){return st.dlr;},function(v){st.dlr=+v;},'Siemens: Deep Resolve、Canon: AiCE。雑音を下げる（強すぎると平滑化）'));
      det.appendChild(chk('深層学習による高分解能化',function(){return st.sr;},function(v){st.sr=v;},'Siemens: Deep Resolve Sharp、Canon: PIQE（名称要確認）。シミュレーションでは取得範囲外の高周波を一部補う近似'));
      det.appendChild(sel('k空間フィルタ',[['none','なし（生データ）'],['weak','弱（既定：外周を緩やかに減衰）'],['hamming','ハミング（Gibbs 低減・ぼける）']],function(){return st.filter;},function(v){st.filter=v;}));
    }
  });
  /* オプション */
  var o=sq.o||[], det2=grp('脂肪抑制・オプション');
  if(o.indexOf('fs')>=0 || /dwi/.test(sq.k)){ var fsOpts=[['none','なし'],['chess','化学シフト選択（CHESS／Fat Sat）'],['spair','断熱パルス（SPAIR）'],['we','水選択励起（WE／PASTA）']]; if(/dwi|dti/.test(sq.k)) fsOpts.push(['stir','STIR（反転）']); det2.appendChild(tagK('fs',sel('脂肪抑制',fsOpts,function(){return st.fs;},function(v){st.fs=v;},'磁場不均一に弱いのは CHESS・SPAIR・水選択励起。STIR と Dixon は均一だが原理が異なる'))); }
  if(o.indexOf('restore')>=0) det2.appendChild(chk('フリップバック（RESTORE／T2 Plus）',function(){return st.restore;},function(v){st.restore=v;},'エコートレイン終了時の横磁化を縦に戻す。短いTRでも液体が明るい'));
  if(o.indexOf('mt')>=0) det2.appendChild(chk('MTパルス（MTC／SORS-STC）',function(){return st.mt;},function(v){st.mt=v;},'高分子と結合した水の信号を下げる（白質・筋・軟骨が低下）'));
  if(o.indexOf('tone')>=0) det2.appendChild(chk('傾斜フリップ角（TONE／ISCE）',function(){return st.tone;},function(v){st.tone=v;}));
  if(o.indexOf('vsat')>=0) det2.appendChild(chk('静脈の飽和パルス',function(){return st.vsat;},function(v){st.vsat=v;}));
  if(o.indexOf('flowcomp')>=0||sq.gre) det2.appendChild(chk('流れ補正（GMN／Flow Comp）',function(){return st.flowcomp;},function(v){st.flowcomp=v;},'流れによる位相分散を減らす'));
  det2.appendChild(chk('空間飽和パルス（拍動アーチファクト対策）',function(){return st.satband;},function(v){st.satband=v;},'血管の流入側に飽和パルスを置き、拍動による位相方向のゴーストを減らす'));
  if(o.indexOf('vat')>=0) det2.appendChild(tagK('vat',chk('VAT（view angle tilting）',function(){return st.vat;},function(v){st.vat=v;},'Siemens: WARP、Canon: VAT。面内の位置ずれを補正')));
  if(o.indexOf('semac')>=0) det2.appendChild(numRow('semac','SEMAC 補正ステップ','',0,24,1,function(){return st.semac;},function(v){st.semac=v;},'面直交方向の歪みを補正（時間はステップ数に比例して延長）'));
  if(/dwi/.test(sq.k)) det2.appendChild(numRow('cdwi','計算DWI の b 値（0=なし）','s/mm²',0,3000,50,function(){return st.cdwi;},function(v){st.cdwi=v;},'Siemens: Computed b-values、Canon: cDWI'));
  if(sq.k==='mrs') det2.appendChild(sel('ボクセル位置',[['normal','正常白質'],['lesion','病変（腫瘍）']],function(){return st.mrsVox;},function(v){st.mrsVox=v;}));
  var det3=grp('動き対策・同期・位相方向');
  det3.appendChild(tagK('resp',sel('呼吸',[['none','なし（自由呼吸）'],['bh','息止め'],['trig','呼吸同期'],['nav','ナビゲータ'],['radial','ラジアル（BLADE／JET）']],function(){return st.resp;},function(v){st.resp=v;})));
  det3.appendChild(sel('心電図同期',[['none','なし'],['pro','前向き同期'],['retro','後ろ向き同期']],function(){return st.ecg;},function(v){st.ecg=v;}));
  det3.appendChild(numRow('hr','心拍数','bpm',40,140,1,function(){return st.hr;},function(v){st.hr=v;}));
  var plx=MS.PHANTOMS[st.phantom].plane; var peOpts=plx==='sag'?[['AP','前後（AP）'],['SI','上下（SI）']]:(plx==='cor'?[['RL','左右（RL）'],['SI','上下（SI）']]:[['AP','前後（AP）'],['RL','左右（RL）']]);
  det3.appendChild(sel('位相エンコード方向',peOpts,function(){return st.pe;},function(v){st.pe=v;},'折り返し・動きのゴースト・化学シフトの向きが変わる'));
  var det4=grp('造影');
  if(!sq.forceAgent){ det4.appendChild(sel('造影剤',[['none','なし'],['eca','細胞外液性'],['eob','Gd-EOB-DTPA']],function(){return st.agent;},function(v){ st.agent=v; st.cphase=v==='none'?0:Math.max(1,st.cphase); buildParams(); }));
    if(st.agent!=='none'){ var ph=MS.GBCA[st.agent].phases; det4.appendChild(sel('時相',ph.map(function(n,i){return [i,n];}),function(){return st.cphase;},function(v){st.cphase=+v;})); det4.appendChild(numRow('dose','投与量（標準量比）','×',0.25,3,0.25,function(){return st.dose;},function(v){st.dose=v;})); } }
  else det4.appendChild(el('div',{class:'chk'},'このシーケンスは造影後（遅延相）を想定して計算します。'));
  var det5=grp('装置・再構成');
  det5.appendChild(numRow('grad','傾斜磁場強度（最大）','mT/m',20,100,1,function(){return st.grad;},function(v){st.grad=v;},'拡散強調像の最短TEに影響'));
  det5.appendChild(chk('受信感度の補正（Prescan Normalize 等）',function(){return st.norm;},function(v){st.norm=v;},'表面コイル由来の明るさのむらを補正（中心部の雑音は相対的に増える）'));
  det5.appendChild(chk('B1 不均一の補正（3T 体部）',function(){return st.b1corr;},function(v){st.b1corr=v;},'多チャンネル送信・誘電パッド等'));
  det5.appendChild(chk('シミング（高次）',function(){return st.shim;},function(v){st.shim=v;},'磁場の不均一を減らす'));
  det5.appendChild(chk('高速表示（256格子で計算）',function(){return st.fast;},function(v){st.fast=v;},'マトリクス 256 超でも 256 格子で計算して速くする'));
  var det6=grp('計算方法');
  det6.appendChild(chk('精密計算（EPG）',function(){return st.epg;},function(v){st.epg=v;},'組織ごとの信号を拡張位相グラフ（EPG）で計算します。再収束角が180°未満のFSEの刺激エコー、IRの定常状態、RFスポイリングつきGRE、FISP／PSIFが、Bloch方程式と同じ結果になります。グラフにも反映されます。'));
  det6.appendChild(chk('Bloch準拠モード',function(){return st.bloch;},function(v){st.bloch=v;},'画素ごとのB1・磁場ずれで磁化を求め、k空間の各サンプルを信号式から直接足し合わせて画像を作ります（SE・FSE・IR・シングルショットFSE・2D GRE・bSSFP）。1枚に1〜3秒かかります。'));
  det6.appendChild(el('p',{class:'sim-note'},'Bloch準拠モードでは、化学シフト・磁場ずれによる歪み・T2*のぼけ・エコーごとの信号の違いが、近似ではなく信号式から出ます。体動・流れ・EPI・3Dは通常の計算のままです。'));
}
/* ---------- 状態 ---------- */
function newState(ph,seq,keep){ var prev=st; st=MS.defaultState(ph,seq,keep?prev:null); if(keep&&prev&&prev.phantom===ph){ st.les=prev.les; st.popt=prev.popt; } else { st.les={}; MS.PHANTOMS[ph].les(st.popt).forEach(function(L,i){ if(i===0) st.les[L.id]=true; }); }
  manualW=null; cur=0; var sq=MS.SEQ[seq]; st.B0=B0pref; snrRef=null; refInfo();
  buildPhantomSel(); buildSys(); buildLesions(); buildSeqList(); buildParams(); seqCard(); schedule(); }
function buildSys(){ var b=$('#sys'); b.innerHTML=''; b.appendChild(sel('静磁場',[['0.55','0.55 T'],['1.5','1.5 T'],['3','3.0 T']],function(){return String(st.B0);},function(v){ st.B0=+v; B0pref=+v; buildParams(); })); }
var B0pref=1.5;
function refInfo(){ var sq=MS.SEQ[st.seq]; var s2=MS.defaultState(st.phantom,st.seq); s2.B0=1.5; s2.coilG=MS.PHANTOMS[st.phantom].coilG; s2.coil=MS.PHANTOMS[st.phantom].coil; s2.p.dim3=sq.dim==='3D'; try{ snrRef=MS.derive(s2,sq).snr0; }catch(e){ snrRef=1; } }
function seqCard(){ optPanel(); document.body.setAttribute('data-mode',mode); var sq=MS.SEQ[st.seq]; $('#sqname').textContent=sq.n; $('#sqcat').textContent=mode==='learn'?'勉強用':mode==='mission'?'課題':(MS.CATS.filter(function(c){return c[0]===sq.cat;})[0]||['',''])[1]; $('#v-sim .chapter-no').firstChild.nodeValue=mode==='learn'?'STUDY · ':'PARAMETER LAB PRO · '; document.title=sq.n+' — MRIパラメータシミュレーター Pro'; var v=$('#vend'); v.innerHTML='';
  function cf(c){ if(c==='—') return ''; return '<span class="cf '+c+'">'+({o:'公開資料',c:'比較表',x:'要確認'}[c]||'')+'</span>'; }
  var h='<span class="vp"><b>一般名</b><span>'+sq.gen+'</span></span>'; vlist().forEach(function(vd){ h+='<span class="vp"><b>'+vd[1]+'</b><span>'+(sq[vd[0]]||'—')+cf(sq[vd[0]+'C'])+'</span></span>'; }); v.innerHTML=h;
  $('#sqdesc').textContent=sq.d; wsBar(); }
/* ---------- 表示 ---------- */
var LUT=(function(){ var stops=[[0,[48,18,59]],[0.15,[70,110,230]],[0.35,[30,190,220]],[0.5,[60,230,120]],[0.65,[180,240,50]],[0.8,[250,190,40]],[0.92,[240,90,20]],[1,[150,15,5]]]; var L=[]; for(var i=0;i<256;i++){ var t=i/255,a=0; while(a<stops.length-2&&t>stops[a+1][0]) a++; var s0=stops[a],s1=stops[a+1],f=(t-s0[0])/(s1[0]-s0[0]); L.push([0,1,2].map(function(c){return Math.round(s0[1][c]+(s1[1][c]-s0[1][c])*f);})); } return L; })();
/* WW/WL の表示：信号強度の画像は M0＝100 の目盛り（グラフの縦軸と同じ）で出す */
function wwwl(o,w){ var k=(o.kind==='mag'&&!o.unit)?100:1; return 'WW '+MS.fmt((w.hi-w.lo)*k)+'　WL '+MS.fmt((w.hi+w.lo)/2*k); }
function autoWin(o){ if(o._win) return o._win; var w=autoWin0(o); try{ Object.defineProperty(o,'_win',{value:w,enumerable:false,configurable:true}); }catch(e){} return w; }
function autoWin0(o){ var d=o.data, n=d.length, a=[]; var step=Math.max(1,Math.floor(n/40000)); for(var i=0;i<n;i+=step) if(isFinite(d[i])) a.push(d[i]); a=Float64Array.from(a).sort();
  if(o.kind==='map'&&o.range) return {lo:o.range[0],hi:o.range[1]}; if(o.kind==='phase'&&o.range) return {lo:o.range[0],hi:o.range[1]};
  if(o.kind==='signed'){ var m=Math.max(Math.abs(a[Math.floor(a.length*0.005)]),Math.abs(a[Math.floor(a.length*0.995)])); return {lo:-m,hi:m}; }
  var top=a[a.length-1]||1; var b=a.filter(function(v){return v>top*0.04;}); if(b.length<50) b=a; return {lo:0,hi:b[Math.floor(b.length*0.99)]*1.05||1}; }
function render(o,canvas,win,opts){ var S=res.S, peV=res.geo.peV; if(canvas.width!==S) canvas.width=S; if(canvas.height!==S) canvas.height=S; var ctx=canvas.getContext('2d'), img=ctx.createImageData(S,S), D=img.data;
  var data=opts.k? res.kmag : o.data; var lo=win.lo, hi=win.hi; if(opts.k){ var mx=-1e9,mn=1e9; for(var i=0;i<data.length;i+=3){ if(data[i]>mx) mx=data[i]; if(data[i]<mn) mn=data[i]; } lo=Math.max(mn,mx-11); hi=mx; }
  var useC=$('#color').checked && (o.kind==='map'||o.kind==='phase') && !opts.k; var lab=res.labC, edge=$('#showLab').checked&&!opts.k;
  for(var Y=0;Y<S;Y++) for(var X=0;X<S;X++){ var q=peV? Y*S+X : X*S+Y; var v=data[q]; var t=(v-lo)/(hi-lo); t=t<0?0:t>1?1:t; var p=(Y*S+X)*4; var r,g,b;
    if(useC){ var c=LUT[Math.round(t*255)]; r=c[0];g=c[1];b=c[2]; if(o.kind==='map'&&v<=0){ r=g=b=0; } } else { r=g=b=Math.round(t*255); }
    if(o.overlay && !opts.k){ var ov=o.overlay[q]; if(ov>o.othr){ var f=Math.min(1,(ov-o.othr)/6); r=255; g=Math.round(60+195*f); b=0; } }
    if(edge){ var q2=peV? Y*S+Math.min(S-1,X+1) : Math.min(S-1,X+1)*S+Y, q3=peV? Math.min(S-1,Y+1)*S+X : X*S+Math.min(S-1,Y+1); if(lab[q]!==lab[q2]||lab[q]!==lab[q3]){ r=255; g=210; b=60; } }
    D[p]=r; D[p+1]=g; D[p+2]=b; D[p+3]=255; }
  ctx.putImageData(img,0,0); }
/* PC：画像以外（見出し・道具・組織の情報・判定欄・見積もり・注意・サムネイル）の高さ。操作で変わらない見込みの値で取る（画像の大きさが操作のたびに変わらないように） */
function otherH(){ var col=document.querySelector('.pro-out'), vt=col&&col.querySelector('.vtools'), multi=res&&res.outs&&res.outs.filter(function(o){ return o.kind!=='spectrum'; }).length>1, lapW=window.innerWidth<1500;
  return 36+30+(vt?vt.offsetHeight+8:36)+26+(mode==='mission'? 80+52+36 : 101+60)+(window.innerWidth<1320?24:0); }
function sizeBase(){ var mob=document.body.classList.contains('mob'); if(mob) return {mob:true,S:Math.min(200,Math.round(window.innerWidth*0.5))};
  var sw=$('#stage').clientWidth||480; var wide=Math.min(pinned&&(cmpMode==='side'||cmpMode==='diff')? (sw-10)/2-4 : sw,900); var mh=Math.max(260,Math.min(900,Math.round(window.innerWidth>=1200?window.innerHeight-330:(window.innerWidth>900?window.innerHeight*0.45:window.innerHeight-200))));
  if(MQW&&MQW.matches){ var col=document.querySelector('.pro-out'); if(col&&col.clientHeight>300) mh=Math.max(220,Math.min(900,col.clientHeight-otherH())); }
  return {mob:false,wide:wide,mh:mh}; }
/* PC：作業画面（パラメータ・画像・グラフ）が、見出しの下から画面の下端までに収まるように高さを決める */
/* 画面が低いPC（ノートPC）では、作業画面が画面いっぱいになる位置までスクロールする（見出しは上へ戻れば見える） */
function toWorkspaceNow(){ fitGrid(); toWorkspace0(); toWorkspace(); }
var tw2=null, twY=-1; function toWorkspace(){ fitGrid(); requestAnimationFrame(toWorkspace0); clearTimeout(tw2); tw2=setTimeout(function(){ if(window.scrollY===0||Math.abs(window.scrollY-twY)<=4){ fitGrid(); toWorkspace0(); } },400); /* レイアウトが落ち着いた後にもう一度（ユーザーが動かしていなければ） */ }
function toWorkspace0(){ if(!(MQW&&MQW.matches)||!document.body.classList.contains('wsfull')||view!=='sim') return; var g=$('#wsbar'); if(!g||g.hidden) g=document.querySelector('.pro-grid'); if(!g) return; var sg_=$('#stage'), pg_=document.querySelector('.pro-grid'), T_=null; if(g.id==='wsbar'&&sg_&&pg_){ pg_.style.marginTop=''; var ab=sg_.getBoundingClientRect().top+window.scrollY, fr=Math.ceil(ab)-ab; if(fr>0.01&&fr<0.99){ var pv_=pg_.previousElementSibling; while(pv_&&pv_.hidden) pv_=pv_.previousElementSibling; var m0=Math.max(parseFloat(getComputedStyle(pg_).marginTop)||0, pv_?parseFloat(getComputedStyle(pv_).marginBottom)||0:0); pg_.style.marginTop=(m0+fr)+'px'; } /* 余白（margin）で吸収：列の高さ＝画像の大きさは変えない */ T_=Math.floor(sg_.getBoundingClientRect().top-g.getBoundingClientRect().top+12); } /* 画像の上端を整数 px にそろえ、毎回同じ位置へ（メニュー開閉の前後で 1px もずれないように） */ var y=g.getBoundingClientRect().top+window.scrollY-12; if(T_!=null) y=sg_.getBoundingClientRect().top+window.scrollY-T_; y=Math.round(y); twY=y; if(Math.abs(window.scrollY-y)>0.5) window.scrollTo({top:y,behavior:'instant'}); }
function wsBar(){ var b=$('#wsbar'); if(!b) return; var on=!!(MQW&&MQW.matches)&&!document.body.classList.contains('mob')&&document.body.classList.contains('wsfull')&&view==='sim'&&!!st; b.hidden=!on; var gb=$('#wsgoal'); if(!on){ b.innerHTML=''; if(gb){ gb.hidden=true; gb.innerHTML=''; } return; } b.innerHTML='';
  if(gb){ gb.hidden=true; gb.innerHTML=''; } b.classList.toggle('wsmis',mode==='mission'&&!!mission); /* 課題中は帯そのものを課題のバナー（太字・囲み・2行）に */
  var mb=el('button',{type:'button',class:'wsmenu',title:'左のメニュー（シーケンスの一覧・モードの切り替え）を出す','aria-label':'左のメニュー（シーケンスの一覧・モードの切り替え）を出す'},'☰'); mb.onclick=function(){ var t=$('#sbtog'); if(t){ var hid=document.body.classList.contains('sbhide'); t.click(); sbTemp=hid; } }; b.appendChild(mb);
  var sq=el('select',{'aria-label':'シーケンス',class:'wsseq'});
  if(mode==='learn'){ MS.LEARN.forEach(function(L){ var op=el('option',{value:L.seq},MS.SEQ[L.seq].n); if(L.seq===st.seq) op.selected=true; sq.appendChild(op); }); sq.onchange=function(){ startLearn(sq.value); };
    var li=MS.LEARN.map(function(L){ return L.seq; }).indexOf(st.seq); var pv=el('button',{type:'button',title:'前のシーケンス','aria-label':'前のシーケンス'},'←'), nx=el('button',{type:'button',title:'次のシーケンス','aria-label':'次のシーケンス'},'→'); pv.disabled=li<=0; nx.disabled=li<0||li>=MS.LEARN.length-1; pv.onclick=function(){ if(li>0) startLearn(MS.LEARN[li-1].seq); }; nx.onclick=function(){ if(li<MS.LEARN.length-1) startLearn(MS.LEARN[li+1].seq); }; b.appendChild(pv); b.appendChild(sq); b.appendChild(nx); }
  else if(mode==='expert'){ (MS.CATS||[]).forEach(function(c){ var og=el('optgroup',{label:c[1]}); Object.keys(MS.SEQ).forEach(function(k){ if(MS.SEQ[k].cat===c[0]){ var op=el('option',{value:k},MS.SEQ[k].n); if(k===st.seq) op.selected=true; og.appendChild(op); } }); if(og.children.length) sq.appendChild(og); }); sq.onchange=function(){ newState(st.phantom,sq.value,true); setHash('expert'); toWorkspaceNow(); }; b.appendChild(sq); }
  var ps=$('#phsel'); if(ps){ var c=ps.cloneNode(true); c.removeAttribute('id'); c.value=st.phantom; c.onchange=function(){ if(mode==='mission') quitMission(true); newState(c.value, st.seq); }; b.appendChild(c); }
  var bs=el('select',{'aria-label':'静磁場'}); [['0.55','0.55 T'],['1.5','1.5 T'],['3','3.0 T']].forEach(function(o){ var op=el('option',{value:o[0]},o[1]); if(String(st.B0)===o[0]) op.selected=true; bs.appendChild(op); }); bs.onchange=function(){ st.B0=+bs.value; B0pref=+bs.value; buildSys(); buildParams(); schedule(); }; if(mode!=='mission') b.appendChild(bs);
  var t=el('span',{class:'wst'}); setTimeout(function(){ t.title=t.textContent; },0); if(mode==='mission'&&mission){ t.className='wst wsgoal'; t.setAttribute('role','note'); t.appendChild(el('span',{class:'lab'},'課題')); t.appendChild(el('b',{class:'tt'},mission.title)); t.appendChild(el('span',{class:'gg'},mission.goal)); } else if(mode==='learn'&&MS.LEARN_MAP[st.seq]){ var L=MS.LEARN_MAP[st.seq]; (L.pre||[]).forEach(function(x){ var pb=el('button',{type:'button'},x[0]); pb.onclick=function(){ Object.keys(x[1]).forEach(function(k){ st.p[k]=x[1][k]; lastChanged=k; }); if(x[2]) Object.keys(x[2]).forEach(function(k){ st[k]=x[2][k]; }); buildParams(); schedule(); }; b.appendChild(pb); }); t.appendChild(el('b',{},'学習：')); t.appendChild(document.createTextNode(L.goal)); } b.appendChild(t);
  var up=el('button',{type:'button'},'↑ 詳しく'); up.onclick=function(){ window.scrollTo({top:0,behavior:'smooth'}); }; b.appendChild(up); }
/* PC：高さに余裕があるときは中央の列（画像）を広げ、列の下が空かないように */
function fitCols(){ var g=document.querySelector('.pro-grid'), col=document.querySelector('.pro-out'); if(!g||!col) return; if(!(MQW&&MQW.matches)||document.body.classList.contains('mob')){ g.style.removeProperty('grid-template-columns'); return; }
  g.style.removeProperty('grid-template-columns'); /* 毎回、素の配置から決め直す（メニューの開閉の後も同じ配置に戻る） */ var lap=window.innerWidth<1500, gap=lap?10:14, W=g.clientWidth, pMin=lap?250:(W>1500?380:420), cMin=lap?290:(W>1500?Math.max(480,Math.round(W*0.3)):400), want=Math.round(col.clientHeight-otherH()+30), cur=col.clientWidth, maxMid=W-pMin-cMin-2*gap;
  if(want<=cur+8||maxMid<=cur+8) return;
  var mid=Math.min(want,maxMid); g.style.setProperty('grid-template-columns','minmax('+pMin+'px,0.85fr) '+mid+'px minmax('+cMin+'px,1fr)','important'); }
function paramCols(){ var pp=document.querySelector('.pro-params'); if(pp) pp.classList.toggle('onecol',!document.body.classList.contains('mob')&&pp.clientWidth<430); }
function fitGrid(){ fitGrid0(); var oc=document.querySelector('.pro-out'), w0=oc?oc.clientWidth:0; fitCols(); paramCols(); if(oc&&oc.clientWidth!==w0&&res&&view==='sim') show(res); try{ learnSide(); }catch(e){} }
function fitGrid0(){ var g=document.querySelector('.pro-grid'); if(!g) return; var rt=document.documentElement; if(!(MQW&&MQW.matches)||document.body.classList.contains('mob')){ rt.style.removeProperty('--gridH'); return; }
  var top=g.getBoundingClientRect().top+window.scrollY, avail=Math.floor(window.innerHeight-top-12); var col=document.querySelector('.pro-out'), cw=col?col.clientWidth-30:500, imgFit=avail-24-otherH(); var wsf=imgFit<Math.min(cw,520); /* 画像が小さくなりすぎるなら、作業画面を画面いっぱいに */ document.body.classList.toggle('wsfull',wsf); wsBar(); var wb_=$('#wsbar'), gh_=(wsf&&wb_&&!wb_.hidden&&wb_.classList.contains('wsmis'))? Math.max(0,wb_.offsetHeight-36) : 0; var v=wsf? 'calc(100vh - '+(68+gh_)+'px)' : avail+'px';  if(rt.style.getPropertyValue('--gridH')!==v){ rt.style.setProperty('--gridH',v); if(res&&view==='sim') show(res); } }
function cssSize(){ var g=res.geo, b=sizeBase(); if(b.mob){ var ar0=g.fovpe/g.fov, S=b.S, w0,h0; if(g.peV){ w0=S; h0=S*ar0; } else { w0=S*ar0; h0=S; } var k0=S/Math.max(w0,h0); return [Math.round(w0*k0),Math.round(h0*k0)]; }
  var wide=b.wide, mh=b.mh, ar=g.fovpe/g.fov; var w,h; if(g.peV){ w=wide; h=wide*ar; } else { w=wide*ar; h=wide; } if(h>mh){ var k=mh/h; h=mh; w=w*k; } return [Math.round(w),Math.round(h)]; }
/* 画像の枠の高さを、位相方向FOVなどで縦横比が変わっても一定に保つ（周りが動かないように） */
function stageReserve(){ var b=sizeBase(); if(b.mob) return b.S+2; var sw=$('#stage').clientWidth||480; return Math.round(Math.min(sw,900,b.mh))+2; /* +2 は画像の枠線 */ /* 比較の見せ方を変えても枠の高さは同じ */ }
function panel(o,title,sub,win,isPin){ var wrap=el('div',{class:'cv','data-main':'1'}); var c=el('canvas'); render(o,c,win,{k:!isPin&&$('#showK').checked}); var sz=cssSize(); c.style.width=sz[0]+'px'; c.style.height=sz[1]+'px'; wrap.classList.toggle('small',sz[0]<450); wrap.appendChild(c); c.setAttribute('role','img'); c.setAttribute('tabindex','0'); c.setAttribute('aria-label',String(title).replace(/<br>/g,'、').replace(/<[^>]+>/g,'')+'、'+String(o.name||'')+'。'+String(sub).replace(/<br>/g,'、').replace(/<[^>]+>/g,''));
  wrap.appendChild(el('div',{class:'lab',html:title})); wrap.appendChild(el('div',{class:'lab2',html:sub}));
  var pl=MS.PHANTOMS[st.phantom].plane; var L=pl==='sag'?['S','I','A','P']:(pl==='cor'?['S','I','R','L']:['A','P','R','L']); [['top:4px;left:50%',L[0]],['bottom:4px;left:50%',L[1]],['left:4px;top:50%',L[2]],['right:4px;top:50%',L[3]]].forEach(function(a){ var d=el('div',{class:'ori',style:a[0]},a[1]); wrap.appendChild(d); });
  return {wrap:wrap,c:c}; }
function updPanel(wrap,o,title,sub,win){ var c=wrap.querySelector('canvas'); render(o,c,win,{k:$('#showK').checked}); var sz=cssSize(); var w=sz[0]+'px', h=sz[1]+'px'; if(c.style.width!==w) c.style.width=w; if(c.style.height!==h) c.style.height=h; wrap.classList.toggle('small',sz[0]<450); /* 小さい画像では注記を減らす（解剖に重ねない） */
  c.setAttribute('aria-label',String(title).replace(/<br>/g,'、').replace(/<[^>]+>/g,'')+'、'+String(o.name||'')+'。'+String(sub).replace(/<br>/g,'、').replace(/<[^>]+>/g,''));
  var l1=wrap.querySelector('.lab'), l2=wrap.querySelector('.lab2'); if(l1.innerHTML!==title) l1.innerHTML=title; if(l2.innerHTML!==sub) l2.innerHTML=sub;
  var pl=MS.PHANTOMS[st.phantom].plane; var L=pl==='sag'?['S','I','A','P']:(pl==='cor'?['S','I','R','L']:['A','P','R','L']); wrap.querySelectorAll('.ori').forEach(function(d,i){ if(d.textContent!==L[i]) d.textContent=L[i]; }); return {wrap:wrap,c:c}; }
function show(r){ res=r; var o=res.outs[cur]||res.outs[0]; if(!res.outs[cur]) cur=0; var stg=$('#stage');
  $('#imgttl').textContent=o.name;
  if(o.kind==='spectrum'){ stg.innerHTML=''; stg.style.minHeight=stageReserve()+'px'; /* スペクトルでも枠の高さは同じ */ var cv=el('canvas',{width:720,height:380}); cv.style.width='100%'; cv.style.maxWidth='720px'; cv.style.background='#0b1214'; cv.style.borderRadius='8px'; stg.appendChild(cv); drawSpec(cv,o.spec); }
  else { var win=manualW||autoWin(o); var sub='<span class="vx">'+MS.fmt(res.info.dx)+'×'+MS.fmt(res.info.dy)+'×'+MS.fmt(res.info.dz)+' mm'+(o.unit?'　'+o.unit:'')+'<br></span>'+wwwl(o,win);
    var ttl=MS.SEQ[st.seq].n+'<br>'+(MS.PHANTOMS[st.phantom].n)+'　'+st.B0+' T', ex=stg.querySelector('.cv[data-main]'), P;
    var fm=document.activeElement&&stg.contains(document.activeElement)? (document.activeElement.getAttribute('data-m')||document.activeElement.tagName) : null;
    if(!pinned&&ex&&stg.children.length===1) P=updPanel(ex,o,ttl,sub,win); else { stg.style.minHeight=stg.offsetHeight+'px'; /* 作り直す間も高さを保ち、スクロール位置が先頭に戻らないように */ stg.innerHTML=''; P=panel(o,ttl,sub,win); stg.appendChild(P.wrap); }
    attachMouse(P.c,o,win);
    if(pinned) cmpView(stg,P);
    stg.style.minHeight=stageReserve()+'px';
    if(fm){ var fe=stg.querySelector(fm==='CANVAS'?'.cv[data-main] canvas':'[data-m="'+fm+'"]'); if(fe) fe.focus({preventScroll:true}); } }
  cmpTable();
  /* サムネイル */
  var th=$('#thumbs'), tl=res.outs.length>1? res.outs.map(function(oo,i){ return oo.kind==='spectrum'?null:[i,oo]; }).filter(Boolean) : [], tsig=tl.map(function(x){ return x[1].name; }).join('|')+'|'+res.S+'|'+res.geo.fov+'|'+res.geo.fovpe+'|'+res.geo.peV;
  var thH=Math.round(96*(res.geo.peV?res.geo.fovpe/res.geo.fov:res.geo.fov/res.geo.fovpe))+'px';
  if(th.dataset.sig===tsig&&th.children.length===tl.length){ tl.forEach(function(x,j){ var b=th.children[j]; b.setAttribute('aria-pressed',String(x[0]===cur)); render(x[1],b.querySelector('canvas'),autoWin(x[1]),{}); }); }
  else { th.innerHTML=''; th.dataset.sig=tsig; tl.forEach(function(x){ var i=x[0], oo=x[1]; var b=el('button',{'aria-pressed':String(i===cur),title:oo.name}); var c=el('canvas'); render(oo,c,autoWin(oo),{}); c.style.width='96px'; c.style.height=thH; b.appendChild(c); b.appendChild(el('span',{},oo.name)); b.onclick=function(){ cur=i; manualW=null; show(res); }; th.appendChild(b); }); }
  buildChartUI(); metrics(); clearTimeout(lateT); lateT=setTimeout(function(){ if(res){ kfillSafe(); psdDraw(); } },120); /* 画面の下の図は少し遅らせて（スライダー操作を軽く） */ bars(o); markAdjusted(); unitHints(); missionEval(); if(mode!=='mission') mstatHide(); syncHash();
  if(fresh&&chart.follow&&lastChanged&&chartKeys().indexOf(lastChanged)>=0&&chart.mode==='curve'&&chart.xk!==lastChanged){ chart.xk=lastChanged; } fresh=false;
  buildChartUI(); reqChart(); }
function attachMouse(c,o,win){ var drag=null; c.onpointerdown=function(e){ drag={x:e.clientX,y:e.clientY,w:Object.assign({},win)}; c.setPointerCapture(e.pointerId); };
  c.onpointermove=function(e){ var rc=c.getBoundingClientRect(); var X=Math.floor((e.clientX-rc.left)/rc.width*res.S), Y=Math.floor((e.clientY-rc.top)/rc.height*res.S); hover(X,Y,o);
    if(drag){ var ww=drag.w.hi-drag.w.lo, wl=(drag.w.hi+drag.w.lo)/2; var k=(drag.w.hi-drag.w.lo||1)/200; ww=Math.max(1e-6,ww+(e.clientX-drag.x)*k); wl=wl-(e.clientY-drag.y)*k; manualW={lo:wl-ww/2,hi:wl+ww/2}; render(o,c,manualW,{k:$('#showK').checked}); var l2=c.parentNode&&c.parentNode.querySelector('.lab2'); if(l2) l2.innerHTML=l2.innerHTML.replace(/WW [^<]*$/,wwwl(o,manualW)); } };
  c.onpointerup=function(){ if(drag&&manualW) show(res); drag=null; }; c.ondblclick=function(){ manualW=null; show(res); }; }
function hover(X,Y,o){ if(X<0||Y<0||X>=res.S||Y>=res.S) return; var q=res.geo.peV? Y*res.S+X : X*res.S+Y; var li=res.labC[q]; var t=li>=0?res.tps[li]:null; var v=o.data[q];
  var s=(t?'<b>'+t.n+'</b>　':'')+'値 '+MS.fmt(v)+(o.unit?' '+o.unit:'');
  if(t&&t.PD) s+='　｜ T1 '+Math.round(t.T1)+' ms, T2 '+Math.round(t.T2)+' ms, T2* '+MS.fmt(t.T2s)+' ms, ADC '+t.ADC+(t.dR1?'，造影 ΔR1 '+MS.fmt(t.dR1)+' s⁻¹':'')+(t.ff?'，脂肪分率 '+Math.round(t.ff*100)+'%':'');
  $('#hover').innerHTML=s; }
function mmss(s){ if(s<60) return s.toFixed(1)+' 秒'; var m=Math.floor(s/60), r=Math.round(s-m*60); if(r===60){ m++; r=0; } return m+' 分 '+(r<10?'0':'')+r+' 秒'; }
function metrics(){ var i=res.info, m=$('#metrics'); m.innerHTML=''; var sq=MS.SEQ[st.seq];
  function add(v,l,cls,full){ var d=el('div',{class:'metric'+(cls?' '+cls:''),title:full||l}); /* カードは短い名前、マウスを乗せると正式な名前 */ d.appendChild(el('b',{},v)); d.appendChild(el('span',{},l)); m.appendChild(d); }
  add(mmss(i.T),'撮像時間',(st.resp==='bh'&&i.T>22?'bad ':'')+'k-t');
  add(sq.k==='mrs'?'—':Math.round(i.snr0/(snrRef||i.snr0)*100)+' %','SNR（既定条件比）',(i.snr0/(snrRef||1)<0.5?'mid ':'')+'k-snr');
  add(MS.fmt(i.dx)+'×'+MS.fmt(i.dy)+'×'+MS.fmt(i.dz),'ボクセル（mm）','','取得ボクセル（mm）');
  add(Math.round(i.sar)+' %','SAR（上限比）',(i.sar>100?'bad ':(i.sar>70?'mid ':''))+'k-sar','SAR（上限比・相対）');
  if(i.tres) add(MS.fmt(i.tres)+' ms','時間分解能');
  if(i.conc>1) add(i.conc+' 回に分割','分割収集','','分割収集（スライスがTRに入らない）');
  if(i.etlEPI) add(i.etlEPI+' × '+MS.fmt(i.p.esp_epi)+' ms','EPI エコー数 × 間隔');
  if(i.R>1||i.CS>1||(st.p.sms||1)>1) add('×'+MS.fmt(i.R*(i.Rz||1)*(i.CS||1)*(st.p.sms||1)),'総加速','','総加速（PI×CS×SMS）');
  add(MS.fmt(i.tro)+' ms','読出し時間','','読出し時間（1/BW）');
  if(st.B0) add(MS.fmt(Math.abs(MS.FAT_PPM*42.577*st.B0/st.p.bw*1))+' 画素','化学シフト','','化学シフト（読出し方向）');
  var h3m=document.querySelector('.pro-out .sim-image h3'); if(h3m) h3m.setAttribute('data-mini',mmss(i.T)+' · SNR '+(sq.k==='mrs'?'—':Math.round(i.snr0/(snrRef||i.snr0)*100)+'%')+(i.W.length?' · 注意 '+i.W.length:''));
  var w=$('#warns'); var wOld=w.textContent; w.innerHTML=''; var seenW={}; i.W.forEach(function(x){ if(seenW[x.t]) return; seenW[x.t]=1; w.appendChild(el('li',{class:x.lv,title:x.t},x.t)); }); if(!w.children.length) w.appendChild(el('li',{class:'none'},'注意事項なし')); if(warnsA11y) try{ warnsA11y(); }catch(e){} if(w.classList.contains('open')&&w.textContent!==wOld){ w.classList.remove('open'); if(w.hasAttribute('aria-expanded')) w.setAttribute('aria-expanded','false'); } /* 注意の内容が変わったら閉じる */ w.title=i.W.map(function(x){ return x.t; }).join('\n'); }
/* 単位の補足：スライス間隔は mm、受信バンド幅は全体の kHz も出す（装置によって入力の単位が違うため） */
function unitHints(){ function put(k,t){ var nm=document.querySelector('#params label[data-k="'+k+'"] .nm'); if(!nm) return; var u=nm.querySelector('.uh'); if(!u){ u=el('span',{class:'uh'}); nm.appendChild(u); } if(u.textContent!==t) u.textContent=t; }
  var p=st.p; if(p.gap!=null&&p.thk) put('gap','＝ '+MS.fmt(p.thk*p.gap/100)+' mm'); if(p.bw&&p.nx) put('bw','±'+MS.fmt(p.bw*p.nx/2000)+' kHz'); }
function markAdjusted(){ grpBadges(); markAdjusted0(); }
function markAdjusted0(){ var p=res.info.p; document.querySelectorAll('#params label.sim-control[data-k]').forEach(function(lb){ var k=lb.dataset.k; if(!k) return; lb.classList.toggle('adj', p[k]!==undefined && Math.abs(p[k]-st.p[k])>1e-6); }); }
function medians(r,o){ if(o._med) return o._med; var m=medians0(r,o); try{ Object.defineProperty(o,'_med',{value:m,enumerable:false,configurable:true}); }catch(e){} return m; }
function medians0(r,o){ var S=r.S, lab=r.labC, acc={}; for(var q=0;q<S*S;q++){ var li=lab[q]; if(li<=0) continue; (acc[li]=acc[li]||[]).push(o.data[q]); } var m={}; Object.keys(acc).forEach(function(li){ var a=Float64Array.from(acc[li]).sort(); m[r.tps[li].key]={v:a[a.length>>1],n:a.length,li:+li}; }); return m; }
function prevOut(o){ if(!prevRes||prevRes.seq!==st.seq) return null; for(var i=0;i<prevRes.outs.length;i++) if(prevRes.outs[i].name===o.name&&prevRes.outs[i].data) return prevRes.outs[i]; return null; }
function bars(o){ var box=$('#bars'); box.innerHTML=''; res.seq=st.seq; if(o.kind==='spectrum'){ box.innerHTML='<tr><td colspan="5">スペクトル表示では組織ごとの信号を出しません。</td></tr>'; return; }
  var cm=medians(res,o), po=prevOut(o), pm=po?medians(prevRes,po):null;
  var rows=Object.keys(cm).map(function(k){ return {k:k,v:cm[k].v,n:cm[k].n,li:cm[k].li}; }).filter(function(r){ return r.n>30; }).sort(function(a,b){ return b.v-a.v; });
  var mx=Math.max.apply(null,rows.map(function(r){return Math.abs(r.v);}))||1; var sig=1/res.info.snr0;
  rows.forEach(function(r){ var t=res.tps[r.li]; var tr=el('tr'); tr.appendChild(el('td',{},t.n)); tr.appendChild(el('td',{},t.PD?(Math.round(t.T1)+' / '+Math.round(t.T2)+' / '+MS.fmt(t.T2s)+' ms'+(t.dR1?'（ΔR1 '+MS.fmt(t.dR1)+' s⁻¹）':'')):'—'));
    var td=el('td'); var bc=el('div',{class:'bar-cell'}); var bar=el('i'); bar.style.width=Math.max(2,Math.abs(r.v)/mx*90)+'px'; bar.style.background=colorOf(r.k); bc.appendChild(bar); bc.appendChild(document.createTextNode(o.kind==='mag'?String(Math.round(r.v/mx*100)):MS.fmt(r.v)+(o.unit?' '+o.unit:''))); td.appendChild(bc); tr.appendChild(td);
    tr.appendChild(el('td',{},o.kind==='mag'&&isFinite(sig)?String(Math.round(r.v/sig)):'—'));
    var d='—'; if(pm&&pm[r.k]&&Math.abs(pm[r.k].v)>1e-9){ var ch=(r.v-pm[r.k].v)/Math.abs(pm[r.k].v)*100; d=(ch>0?'+':'')+ch.toFixed(Math.abs(ch)<10?1:0)+' %'; } var tdd=el('td',{},d); if(d!=='—'){ var c=parseFloat(d); if(Math.abs(c)>=1) tdd.style.color=c>0?'var(--rt-ok)':'var(--rt-danger)'; tdd.style.fontWeight='700'; } tr.appendChild(tdd);
    box.appendChild(tr); });
  /* CNR（A 対 B） */
  var mA=cm[chart.A], mB=cm[chart.B]; if(mA&&mB&&o.kind==='mag'){ var cnr=Math.abs(mA.v-mB.v)/sig, lbl='CNR（'+res.tps[mA.li].n+' 対 '+res.tps[mB.li].n+'）'; var extra=''; if(pm&&pm[chart.A]&&pm[chart.B]){ var pc=Math.abs(pm[chart.A].v-pm[chart.B].v)*prevRes.info.snr0; var ch2=(cnr-pc)/Math.max(pc,1e-9)*100; extra=' 前回比 '+(ch2>0?'+':'')+ch2.toFixed(0)+'%'; }
    var mm=$('#metrics'); var dv=el('div',{class:'metric k-cnr',style:'grid-column:1 / -1'}); dv.appendChild(el('b',{},fmtN(cnr)+(extra?'　':'' ))); if(extra){ var sp=el('small',{style:'font-size:12px;font-weight:700;color:'+(parseFloat(extra.replace(/[^-0-9.]/g,''))>=0?'var(--rt-ok)':'var(--rt-danger)')},extra); dv.firstChild.appendChild(sp); } dv.title=lbl; var sp2=el('span',{},'CNR'); sp2.appendChild(el('span',{class:'cnrs'},' '+String(res.tps[mA.li].n).replace(/（.*?）/g,'').slice(0,3)+'/'+String(res.tps[mB.li].n).replace(/（.*?）/g,'').slice(0,3))); sp2.appendChild(el('span',{class:'cnrp'},lbl.replace(/^CNR/,''))); sp2.appendChild(el('small',{class:'cnrh'},'（組織A・Bはグラフで変更）')); dv.appendChild(sp2); mm.insertBefore(dv,mm.firstChild); } }
/* MRS */
function drawSpec(cv,sp){ var g=cv.getContext('2d'), W=cv.width, H=cv.height; g.fillStyle='#0b1214'; g.fillRect(0,0,W,H);
  var x0=40,x1=W-20,y0=20,y1=H-40; function X(ppm){ return x0+(4.2-ppm)/(4.2-0.4)*(x1-x0); }
  var te=sp.te, J=6.9; var mets=sp.lesion?[['Cho',3.22,1.4,200],['Cr',3.03,0.45,150],['Cr',3.92,0.3,120],['NAA',2.01,0.35,250],['Lac',1.33,0.7,1000,'d'],['Lip',1.3,te<60?1.1:0.15,60],['Lip',0.9,te<60?0.7:0.1,60]]:[['NAA',2.01,1.0,250],['Cr',3.03,0.65,150],['Cr',3.92,0.4,120],['Cho',3.22,0.5,200],['mI',3.56,0.45,150,'j'],['Glx',2.3,0.35,120,'j'],['Glx',3.75,0.25,120,'j']];
  var lw=sp.lw/(42.577*sp.B)*0.95; var N=900, ys=new Float32Array(N), Rn=MS.rnd||Math.random;
  for(var i=0;i<N;i++){ var ppm=4.2-(4.2-0.4)*i/(N-1), s=0; mets.forEach(function(m){ var a=m[2]*Math.exp(-te/m[3]); if(m[4]==='d'){ a*=Math.cos(Math.PI*J*te/1000); var dd=J/2/(42.577*sp.B); s+=a/2*L(ppm,m[1]-dd,lw)+a/2*L(ppm,m[1]+dd,lw); } else { if(m[4]==='j') a*=te<60?1:0.25; s+=a*L(ppm,m[1],lw); } }); ys[i]=s+(Math.random()-0.5)*2/Math.max(1,sp.snr)*1.4; }
  function L(x,c,w){ var d=(x-c)/(w/2); return 1/(1+d*d); }
  var mx=0; for(var k=0;k<N;k++) mx=Math.max(mx,Math.abs(ys[k])); var sc=(y1-y0)*0.8/mx, base=y1-(y1-y0)*0.15;
  g.strokeStyle='#2a3a3e'; g.beginPath(); g.moveTo(x0,base); g.lineTo(x1,base); g.stroke();
  g.strokeStyle='#5eead4'; g.lineWidth=1.4; g.beginPath(); for(var j=0;j<N;j++){ var xx=x0+(x1-x0)*j/(N-1), yy=base-ys[j]*sc; if(j) g.lineTo(xx,yy); else g.moveTo(xx,yy); } g.stroke();
  g.fillStyle='#cfe'; g.font='12px sans-serif'; [4,3.5,3,2.5,2,1.5,1,0.5].forEach(function(p){ g.fillText(p.toFixed(1),X(p)-8,y1+16); }); g.fillText('ppm',x1-24,y1+30);
  g.fillStyle='#ffd27a'; var seen={}; mets.forEach(function(m){ if(seen[m[0]+Math.round(m[1])]) return; seen[m[0]+Math.round(m[1])]=1; g.fillText(m[0],X(m[1])-10,y0+12); });
  g.fillStyle='#9fb0b5'; g.fillText('TE '+te+' ms'+(te>=120&&te<=160?'：乳酸の二重線は下向き（J ≈ 7 Hz による位相反転）':'')+'　線幅 ≈ '+MS.fmt(sp.lw)+' Hz',x0,H-6); }
/* ---------- コントラストのグラフ（曲線・2Dマップ） ---------- */
var chart={mode:'curve',xk:null,yk:null,metric:'sig',A:null,B:null,follow:true,full:false,hide:{},data:null,busy:false,queued:false,id:0,defP:null,defKey:null,logk:{},sig:null};
var LOGAX={tr:1,trs:1,bw:1};
var lastChanged=null, prevRes=null, mode='expert';
var MET={sig:'信号（M0=100）',snr:'SNR（組織ごと）',diff:'コントラスト A−B（M0=100）',ratio:'信号比 A/B',cnr:'CNR（|A−B|／雑音）',cnrt:'CNR効率（CNR／√撮像時間）',time:'撮像時間（秒）',sar:'SAR（相対 %）'};
function chartColors(){ var cs=getComputedStyle(document.documentElement); function v(n,d){ var x=cs.getPropertyValue(n).trim(); return x||d; } var pal=v('--ch-pal',''); if(pal) PAL=pal.split(',').map(function(x){return x.trim();}); else PAL=PAL0; return {text:v('--ch-text','#52667d'),text2:v('--ch-text2','#34495f'),grid:v('--ch-grid','#e6edf3'),zero:v('--ch-zero','#9fb0c0'),frame:v('--ch-frame','#b9c8d8'),frame2:v('--ch-frame2','#d7e1eb'),cursor:v('--ch-cursor','#12283e'),dot:v('--ch-dot','#fff'),bg:v('--ch-bg','#fff')}; }
var PAL0=['#007d82','#c2410c','#2c55a5','#9f2f3b','#6d28d9','#15803d','#b45309','#0e7490','#be185d','#4d7c0f','#475569','#a16207','#1d4ed8','#7c2d12']; var PAL=PAL0.slice();
var pworker=null; try{ pworker=new Worker(URL.createObjectURL(new Blob([wsrc],{type:'text/javascript'}))); pworker.onmessage=function(e){ chart.busy=false; if(!e.data.err && e.data.id===chart.id){ chart.data=e.data.r; drawChart(); } else if(e.data.err) console.error(e.data.err); if(chart.queued){ chart.queued=false; reqChart(); } }; }catch(e){ pworker=null; }
function uniq(a){ var o=[]; a.forEach(function(x){ if(o.indexOf(x)<0) o.push(x); }); return o; }
function chartKeys(){ var sq=MS.SEQ[st.seq], ks;
  if(mode==='learn'&&MS.LEARN_MAP[st.seq]) ks=MS.LEARN_MAP[st.seq].p.concat(MS.LEARN_COMMON); else ks=visibleParams(sq);
  ks=ks.filter(function(k){ return k!=='bvals' && MS.PDEF[k] && MS.PDEF[k].max>MS.PDEF[k].min && st.p[k]!==undefined; });
  var gi={con:0,spc:1,geo:2,acc:3}; ks.sort(function(a,b){ return (gi[MS.PDEF[a].g]||0)-(gi[MS.PDEF[b].g]||0); });
  if(/dwi|dti/.test(sq.k)) ks.unshift('b'); if((st.agent&&st.agent!=='none')||sq.forceAgent) ks.push('dose'); ks.push('B0'); return uniq(ks); }
function pdefX(k){ if(k==='b') return {id:'b',n:'b値',u:'s/mm²',min:0,max:4000,step:10}; if(k==='dose') return {id:'dose',n:'造影剤 投与量',u:'×',min:0.1,max:3,step:0.05}; if(k==='B0') return {id:'B0',n:'静磁場',u:'T',min:0.5,max:3,step:0.05};
  var d=MS.PDEF[k]; return {id:k,n:d.n,u:d.u,min:d.min,max:d.max,step:d.step,log:!!LOG[k]}; }
function curX(k){ if(k==='b'){ var b=(st.p.bvals||'0,1000').split(',').map(Number); return b[b.length-1]||1000; } if(k==='dose') return st.dose||1; if(k==='B0') return st.B0; return st.p[k]; }
function anchorOf(k){ var key=st.phantom+'|'+st.seq; if(chart.defKey!==key){ chart.defKey=key; try{ chart.defP=MS.defaultState(st.phantom,st.seq).p; }catch(e){ chart.defP={}; } }
  if(k==='b'){ var b=(chart.defP.bvals||'0,1000').split(',').map(Number); return b[b.length-1]||1000; } if(k==='dose') return 1; if(k==='B0') return 1.5; var v=chart.defP[k]; return (v===undefined||v===null)?curX(k):v; }
function isLog(d){ if(chart.logk[d.id]!==undefined) return chart.logk[d.id]&&d.min>0; return !!LOGAX[d.id]&&d.min>0; }
/* 横軸の範囲：現在値ではなく、このシーケンスの既定値を基準に固定（動かしても軸は動かず、縦線だけが動く） */
function xRange(d,v){ var lo=d.min, hi=d.max, a=anchorOf(d.id), lg=isLog(d);
  if(!chart.full){ if(d.id==='B0'){ lo=0.5; hi=3; } else if(d.id==='pf'||d.id==='pfz'){ lo=0.5; hi=1; } else if(d.id==='fa'||d.id==='fa2'){ lo=1; hi=Math.min(180,Math.max(90,a*2)); } else if(d.id==='b'){ lo=0; hi=Math.max(2000,a*2); }
    else if(lg){ lo=Math.max(d.min,a/10); hi=Math.min(d.max,a*10); } else { lo=d.min; hi=Math.min(d.max,Math.max(a*3,d.min+(d.step||1)*10)); } }
  if(isFinite(v)){ if(v<lo) lo=Math.max(d.min,lg?v/1.5:v-(hi-lo)*0.1); if(v>hi) hi=Math.min(d.max,lg?v*1.5:v+(hi-lo)*0.15); }
  if(!(hi>lo)) hi=lo+(d.step||1); return [lo,hi]; }
function samp(d,lo,hi,n){ var a=[]; for(var i=0;i<n;i++){ var t=i/(n-1); a.push((isLog(d)&&lo>0)? lo*Math.pow(hi/lo,t) : lo+(hi-lo)*t); } return a; }
function defaultAB(){ var L=mode==='learn'?MS.LEARN_MAP[st.seq]:null; if(L){ chart.A=L.A; chart.B=L.B; return; }
  var pref=MS.PHANTOMS[st.phantom].ab||{brain:['wm','gm'],chest:['blood_c','myo'],abd:['liver','spleen'],pelvis:['myometrium','jz'],msk:['cartilage','fluid'],spine:['disc_n','marrow_v'],breast:['fgt','fat']}[MS.PHANTOMS[st.phantom].region]||['muscle','fat'];
  if(st.phantom==='pelvisM') pref=['pz','tz']; var les=res?res.tps.filter(function(t){ return MS.TISSUES[t.key]&&MS.TISSUES[t.key].lesion&&t.PD; }):[];
  chart.A=les.length?les[0].key:pref[0]; chart.B=les.length?pref[0]:pref[1]; if(chart.A===chart.B) chart.B=pref[1]; }
function present(){ if(!res) return []; if(res._pr) return res._pr; var p=present0(); try{ Object.defineProperty(res,'_pr',{value:p,enumerable:false,configurable:true}); }catch(e){} return p; }
function present0(){ var cnt={}; if(!res) return []; var lab=res.labC; for(var q=0;q<lab.length;q++){ var li=lab[q]; if(li>0) cnt[li]=(cnt[li]||0)+1; }
  return Object.keys(cnt).map(function(li){ return {li:+li,key:res.tps[li].key,n:res.tps[li].n,c:cnt[li]}; }).filter(function(x){ return res.tps[x.li].PD>0.05; }).sort(function(a,b){ return b.c-a.c; }); }
function buildChartUI(){ var box=$('#chartctl'); if(!box) return; var ae=document.activeElement, idx=-1; if(ae&&box.contains(ae)) idx=[].indexOf.call(box.querySelectorAll('select,button,input'),ae); buildChartUI0(); chartOpt(box); if(idx>=0&&!box.contains(document.activeElement)){ var f=box.querySelectorAll('select,button,input')[idx]; if(f) f.focus({preventScroll:true}); } /* 作り直してもキーボードの位置を保つ */ }
var chOptOpen=false; function chartCompact(){ var pc=document.querySelector('.pro-chart'); return !document.body.classList.contains('mob')&&!!pc&&pc.clientWidth<470; }
function chartOpt(box){ if(!chartCompact()||!box.firstChild) return; var vs=[].filter.call(box.children,function(n){ return n.classList.contains('vtools'); }); if(!vs.length||box.querySelector('.chopt')) return;
  var d=el('details',{class:'chopt'}); if(chOptOpen) d.open=true; d.ontoggle=function(){ chOptOpen=d.open; }; d.appendChild(el('summary',{},'グラフの設定・表示する組織')); vs.forEach(function(n){ d.appendChild(n); }); box.appendChild(d); /* ノートPC：グラフの描画部分を広く */ }
function buildChartUI0(){ var box=$('#chartctl'); if(!box||!res) return; var ks=chartKeys(); if(!chart.xk||ks.indexOf(chart.xk)<0) chart.xk=ks[0]; if(!chart.yk||ks.indexOf(chart.yk)<0||chart.yk===chart.xk) chart.yk=ks.filter(function(k){return k!==chart.xk;})[0]||ks[0];
  var pr=present(); var keys=pr.map(function(x){return x.key;}); if(!chart.A||keys.indexOf(chart.A)<0||!chart.B||keys.indexOf(chart.B)<0) defaultAB(); if(keys.indexOf(chart.A)<0) chart.A=keys[0]; if(keys.indexOf(chart.B)<0) chart.B=keys[1]||keys[0];
  var csig=JSON.stringify([chart.mode,chart.xk,chart.yk,chart.A,chart.B,chart.metric,chart.follow,chart.full,chart.logk,chart.hide,legendAll,keys,ks,st.seq,cur,document.documentElement.getAttribute('data-theme'),mode]); if(box.dataset.sig===csig&&box.firstChild) return; box.dataset.sig=csig; box.innerHTML='';
  var md=el('div',{class:'sim-presets',style:'margin-bottom:6px'}); [['curve','曲線（横軸＝パラメータ）'],['map','2Dマップ（縦横＝パラメータ）']].forEach(function(m){ var b=el('button',{type:'button','aria-pressed':String(chart.mode===m[0])},m[1]); if(chart.mode===m[0]){ b.style.background='var(--rt-accent)'; b.style.color='#fff'; b.style.borderColor='var(--rt-accent)'; } b.onclick=function(){ chart.mode=m[0]; if(m[0]==='map'&&(chart.metric==='sig'||chart.metric==='snr')) chart.metric='cnr'; buildChartUI(); reqChart(); }; md.appendChild(b); }); box.appendChild(md);
  var g=el('div',{class:'sim-controls',style:'grid-template-columns:repeat(2,minmax(0,1fr));margin:6px 0'});
  var xo=ks.map(function(k){ var d=pdefX(k); return [k,d.n+(d.u?'（'+d.u+'）':'')]; });
  g.appendChild(csel('横軸',xo,function(){return chart.xk;},function(v){ chart.xk=v; chart.follow=false; buildChartUI(); reqChart(); }));
  if(chart.mode==='map') g.appendChild(csel('縦軸',xo.filter(function(o){return o[0]!==chart.xk;}),function(){return chart.yk;},function(v){ chart.yk=v; buildChartUI(); reqChart(); }));
  var mo=Object.keys(MET).filter(function(k){ return chart.mode==='curve'||(k!=='sig'&&k!=='snr'); }).map(function(k){ return [k,MET[k]]; }); if(chart.mode==='map') mo.unshift(['sigA','組織Aの信号（M0=100）']);
  g.appendChild(csel(chart.mode==='map'?'色（指標）':'縦軸（指標）',mo,function(){return chart.metric;},function(v){ chart.metric=v; buildChartUI(); drawChart(); }));
  var to=pr.map(function(x){ return [x.key,x.n]; });
  g.appendChild(csel('組織 A',to,function(){return chart.A;},function(v){ chart.A=v; buildChartUI(); drawChart(); }));
  g.appendChild(csel('組織 B',to,function(){return chart.B;},function(v){ chart.B=v; buildChartUI(); drawChart(); }));
  box.appendChild(g);
  var cks=el('div',{class:'vtools',style:'margin:0 0 6px'}); var c1=el('label'); var i1=el('input',{type:'checkbox'}); i1.checked=chart.follow; i1.onchange=function(){ chart.follow=i1.checked; }; c1.appendChild(i1); c1.appendChild(document.createTextNode('変えたパラメータに横軸を合わせる')); cks.appendChild(c1);
  var c2=el('label'); var i2=el('input',{type:'checkbox'}); i2.checked=chart.full; i2.onchange=function(){ chart.full=i2.checked; reqChart(); }; c2.appendChild(i2); c2.appendChild(document.createTextNode('設定範囲の全体')); cks.appendChild(c2);
  var dxl=pdefX(chart.xk); if(dxl.min>0){ var c3=el('label'); var i3=el('input',{type:'checkbox'}); i3.checked=isLog(dxl); i3.onchange=function(){ chart.logk[chart.xk]=i3.checked; reqChart(); }; c3.appendChild(i3); c3.appendChild(document.createTextNode('横軸を対数に')); cks.appendChild(c3); }
  box.appendChild(cks);
  /* 曲線に出す組織 */
  chartColors();
  if(chart.mode==='curve'){ var lg=el('div',{class:'vtools',id:'legend',style:'margin-top:4px'}); var shown=0; pr.forEach(function(x,i){ if(chart.hide[x.key]===undefined) chart.hide[x.key]=!(x.key===chart.A||x.key===chart.B||(shown<5&&!/^(skin|bone|dura|air|marrow_r|choroid|vessel_l)$/.test(x.key))); if(!chart.hide[x.key]) shown++; var lb=el('label',{class:chart.hide[x.key]?'off':''}); var ci=el('input',{type:'checkbox'}); ci.checked=!chart.hide[x.key]; ci.onchange=function(){ chart.hide[x.key]=!ci.checked; lb.className=ci.checked?'':'off'; drawChart(); }; lb.appendChild(ci); var sw=el('span',{class:'lgsw','aria-hidden':'true',html:'<svg width="26" height="8" viewBox="0 0 26 8"><line x1="1" y1="4" x2="25" y2="4" stroke="'+colorOf(x.key)+'" stroke-width="2.4" stroke-dasharray="'+dashOf(x.key).join(' ')+'"/></svg>'}); lb.appendChild(sw); lb.appendChild(document.createTextNode(x.n)); lg.appendChild(lb); }); var nOff=lg.querySelectorAll('label.off').length; if(nOff){ if(legendAll) lg.classList.add('all'); var tg=el('button',{type:'button',class:'lgmore','aria-expanded':String(!!legendAll)},legendAll?'他の組織をたたむ':'他の組織（'+nOff+'件）'); tg.onclick=function(){ legendAll=!legendAll; lg.classList.toggle('all',legendAll); tg.setAttribute('aria-expanded',String(legendAll)); tg.textContent=legendAll?'他の組織をたたむ':'他の組織（'+lg.querySelectorAll('label.off').length+'件）'; }; lg.appendChild(tg); } box.appendChild(lg); }
}
var DASHES=[[],[7,4],[2,3],[9,3,2,3],[4,4],[12,4],[2,2,6,2]]; function dashOf(k){ colorOf(k); return DASHES[colIdx[k]%DASHES.length]; }
var legendAll=false;
var colIdx={}; function colorOf(k){ if(colIdx[k]===undefined) colIdx[k]=Object.keys(colIdx).length; return PAL[colIdx[k]%PAL.length]; }
function csel(name,opts,get,set){ var d=el('label',{class:'sim-control'}); d.appendChild(document.createTextNode(name)); var s=el('select'); opts.forEach(function(o){ var op=el('option',{value:o[0]},o[1]); if(String(get())===String(o[0])) op.selected=true; s.appendChild(op); }); s.onchange=function(){ set(s.value); }; d.appendChild(s); return d; }
function chartSig(){ var c=JSON.parse(JSON.stringify(st)); [chart.xk,chart.mode==='map'?chart.yk:null].forEach(function(k){ if(!k) return; if(k==='b') c.p.bvals=''; else if(k==='dose') c.dose=0; else if(k==='B0') c.B0=0; else if(k==='hr') c.hr=0; else c.p[k]=0; }); return JSON.stringify(c)+'|'+cur+'|'+chart.mode+'|'+chart.full+'|'+JSON.stringify(chart.logk); }
function cursorOnly(){ if(!chart.spec) return; chart.spec.vx=curX(chart.xk); if(chart.mode==='map') chart.spec.vy=curX(chart.yk); drawChart(); }
function reqChart(){ if(!res||!st) return; chartPH($('#chartcv')); var o=res.outs[cur]; if(o&&o.kind==='spectrum'){ chart.data=null; drawChart(); return; }
  var dx=pdefX(chart.xk); dx.log=isLog(dx); var vx=curX(chart.xk), rx=xRange(dx,vx); var spec={mode:chart.mode,xk:chart.xk,out:cur,xs:samp(dx,rx[0],rx[1],chart.mode==='map'?28:81),xd:dx,vx:vx};
  if(chart.mode==='map'){ var dy=pdefX(chart.yk); dy.log=isLog(dy); var vy=curX(chart.yk), ry=xRange(dy,vy); spec.yk=chart.yk; spec.ys=samp(dy,ry[0],ry[1],22); spec.yd=dy; spec.vy=vy; }
  var sg=chartSig()+'|'+spec.xs[0]+'|'+spec.xs[spec.xs.length-1]+(spec.ys?'|'+spec.ys[0]+'|'+spec.ys[spec.ys.length-1]:'')+'|'+spec.xk+'|'+(spec.yk||'');
  if(chart.data&&chart.sig===sg){ cursorOnly(); return; }
  if(chart.busy){ chart.queued=true; return; }
  chart.sig=sg; chart.spec=spec; chart.id++; var snap=JSON.parse(JSON.stringify(st));
  var ccv=$('#chartcv'); if(ccv&&chart.data) ccv.classList.add('stale'); /* 計算中は前の曲線を薄く */
  if(pworker){ chart.busy=true; pworker.postMessage({type:'probe',id:chart.id,st:snap,spec:spec}); }
  else { try{ chart.data=MS.probe(snap,spec); }catch(e){ console.error(e); } drawChart(); } }
function interp(xs,vs,x,lg){ var n=xs.length; if(!(n>1)) return NaN; var f=function(v){ return lg?Math.log(v):v; }; var t=f(x); for(var i=0;i<n-1;i++){ var a=f(xs[i]), b=f(xs[i+1]); if((t>=a&&t<=b)||(t<=a&&t>=b)){ var w=(t-a)/((b-a)||1); return vs[i]+(vs[i+1]-vs[i])*w; } } return NaN; }
function metricVal(pt,keys,m,ti){ var iA=keys.indexOf(chart.A), iB=keys.indexOf(chart.B); var a=pt.v[iA], b=pt.v[iB]; var sc=(pt.kind==='mag'||pt.kind==='signed')?100:1;
  switch(m){ case 'sig': return pt.v[ti]*sc; case 'snr': return pt.v[ti]*pt.snr; case 'sigA': return a*sc; case 'diff': return (a-b)*sc; case 'ratio': return b?a/b:NaN; case 'cnr': return Math.abs(a-b)*pt.snr; case 'cnrt': return Math.abs(a-b)*pt.snr/Math.sqrt(Math.max(pt.T,1e-3)); case 'time': return pt.T; case 'sar': return pt.sar; } return NaN; }
function fmtT(v){ return (Math.abs(v)>=1&&Math.abs(v-Math.round(v))<1e-9)? Math.round(v).toLocaleString() : fmtN(v); }
function fmtN(v){ if(!isFinite(v)) return '—'; var a=Math.abs(v); if(a<1e-12) return '0'; return a>=1000?Math.round(v).toLocaleString():a>=100?v.toFixed(0):a>=10?v.toFixed(1):a>=1?v.toFixed(2):v.toFixed(3); }
function fmtK(v){ var a=Math.abs(v); return a>=1000? (+(v/1000).toFixed(a>=10000?0:1))+'k' : fmtN(v); }
function chartH(cv){ var mini=!!cv.closest('#minichart'); var W=cv.clientWidth||460, big=window.innerWidth>=1200, H=big?Math.max(320,Math.min(480,W*0.74)):310; if(mini){ var ic=document.querySelector('#stage .cv'); H=Math.max(150,Math.round(ic?ic.getBoundingClientRect().height:190)); } else if(MQW&&MQW.matches&&!document.body.classList.contains('mob')){ var pc=cv.closest('.pro-chart'); if(pc&&pc.clientHeight>300){ var top=cv.getBoundingClientRect().top-pc.getBoundingClientRect().top+pc.scrollTop; H=Math.max(200,Math.min(H,Math.floor((pc.clientHeight-top-74)/6)*6)); /* 6px 単位にそろえ、端数で 1px 揺れないように */ } } /* PC：列の残りの高さに合わせる（横軸まで見える） */ return Math.round(H); }
/* 最初の計算が終わる前に、画像とグラフの場所を取っておく（表示されたときに下の内容が押し下げられないように） */
function reserveBoxes(){ var s=$('#stage'); if(s&&(!s.firstChild||s.firstChild.className==='cvph')){ var r=stageReserve(); s.style.minHeight=r+'px'; var ph=s.firstChild||s.appendChild(el('div',{class:'cvph'},'計算中…')); ph.style.width=r+'px'; ph.style.height=r+'px'; } var cc_=$('#chartctl'), pcw=(document.querySelector('.pro-chart')||{}).clientWidth||0; if(cc_&&!cc_.firstChild&&!document.body.classList.contains('mob')&&pcw) cc_.style.setProperty('--chctl',(chartCompact()?274:(pcw>=520?295:325))+'px'); /* グラフの設定欄の高さを先に確保（読み込み中のずれをなくす） */ var cv=$('#chartcv'); if(cv&&!chart.data){ cv.style.height=chartH(cv)+'px'; chartPH(cv); } var kf=$('#kfill'); if(kf&&kf.hidden&&mode!=='learn'){ kf.hidden=false; kf.style.minHeight=(kfOpen!==false?231:46)+'px'; } var pc_=$('#psdcv'); if(pc_){ var W_=pc_.clientWidth||440; pc_.style.height=Math.round(Math.max(230,Math.min(320,W_*0.62)))+'px'; } }
function chartPH(cv){ if(!cv||cv._drawn) return; var W=cv.clientWidth||460, H=chartH(cv), dpr=window.devicePixelRatio||1; cv.width=W*dpr; cv.height=H*dpr; cv.style.height=H+'px'; var g=cv.getContext('2d'); g.setTransform(dpr,0,0,dpr,0,0); g.clearRect(0,0,W,H); g.font='13px '+getComputedStyle(document.body).fontFamily; g.fillStyle=chartColors().text2; g.textAlign='center'; g.fillText('グラフを計算中…',W/2,H/2); } /* グラフが届くまで空白にしない */
function drawChart(){ var cv=$('#chartcv'); if(!cv) return; cv._drawn=true; if(!chart.busy) cv.classList.remove('stale'); var note=$('#chartnote'); var mini=!!cv.closest('#minichart'); var W=cv.clientWidth||460, H=chartH(cv); var dpr=window.devicePixelRatio||1; cv.width=W*dpr; cv.height=H*dpr; cv.style.height=H+'px'; var CC=chartColors(); var g=cv.getContext('2d'); g.setTransform(dpr,0,0,dpr,0,0); g.clearRect(0,0,W,H);
  var D=chart.data, sp=chart.spec, FS=mini?9.5:(W>=430?13:12); g.font=FS+'px '+getComputedStyle(document.body).fontFamily;
  if(!D||!sp||!res){ g.fillStyle=CC.text; g.fillText(res&&res.outs[cur]&&res.outs[cur].kind==='spectrum'?'スペクトルにはグラフを出しません。':'計算中…',12,24); return; }
  var keys=D.keys, m=chart.metric, L=mini?30:50, R=chart.mode==='map'?(mini?34:58):(mini?6:24), T=mini?6:14, B=mini?24:36; var pw=W-L-R, ph=H-T-B;
  var dx=sp.xd, lx=dx.log&&sp.xs[0]>0; var x0=sp.xs[0], x1=sp.xs[sp.xs.length-1]; function X(v){ return L+(lx? Math.log(v/x0)/Math.log(x1/x0) : (v-x0)/(x1-x0))*pw; }
  function ticks(a,b,log){ var t=[]; if(log){ var e0=Math.floor(Math.log10(a)), e1=Math.ceil(Math.log10(b)); for(var e=e0;e<=e1;e++) (mini?(e1-e0>2?[1]:[1,3]):[1,2,5]).forEach(function(k){ var v=k*Math.pow(10,e); if(v>=a*0.999&&v<=b*1.001) t.push(v); }); return t; } var st_=Math.pow(10,Math.floor(Math.log10((b-a)/4||1))); var n=(b-a)/st_; if(n>8) st_*=2; if(n>16) st_*=2.5; if(mini&&(b-a)/st_>4) st_*=2; for(var v=Math.ceil(a/st_)*st_;v<=b+1e-9;v+=st_) t.push(+v.toFixed(10)); return t; }
  g.strokeStyle=CC.frame2; g.fillStyle=CC.text; g.lineWidth=1;
  var lastR=-1e9; ticks(x0,x1,lx).forEach(function(v){ var x=X(v); g.beginPath(); g.moveTo(x,T); g.lineTo(x,T+ph); g.stroke(); g.textAlign='center'; var tx=mini?fmtK(v):fmtT(v), tw=g.measureText(tx).width; if(x-tw/2<lastR+6) return; /* 重なる目盛りの数字は間引く */ lastR=x+tw/2; g.fillText(tx,x,T+ph+(mini?10:14)); });
  g.textAlign='center'; g.fillStyle=CC.text2; g.fillText(dx.n+(dx.u?'（'+dx.u+'）':''),L+pw/2,H-4);
  if(chart.mode==='curve'){
    var series=[]; if(m==='sig'||m==='snr'){ keys.forEach(function(k,i){ if(chart.hide[k]||chart.hide[k]===undefined&&k!==chart.A&&k!==chart.B) return; if(!present().some(function(p){return p.key===k;})) return; series.push({k:k,n:D.names[i],c:colorOf(k),d:dashOf(k),v:D.pts.map(function(pt){ return metricVal(pt,keys,m,i); }),cur:metricVal(D.cur,keys,m,i)}); }); }
    else series.push({k:'m',n:MET[m],c:PAL[0],v:D.pts.map(function(pt){ return metricVal(pt,keys,m); }),cur:metricVal(D.cur,keys,m)});
    var ymin=0,ymax=0; series.forEach(function(s){ s.v.forEach(function(v){ if(isFinite(v)){ if(v<ymin) ymin=v; if(v>ymax) ymax=v; } }); }); if(m==='ratio'){ ymin=Math.min(ymin,0); } if(ymax===ymin) ymax=ymin+1; ymax*=1.06; if(ymin<0) ymin*=1.06;
    function Y(v){ return T+ph-(v-ymin)/(ymax-ymin)*ph; }
    ticks(ymin,ymax,false).forEach(function(v){ var y=Y(v); g.strokeStyle=CC.grid; g.beginPath(); g.moveTo(L,y); g.lineTo(L+pw,y); g.stroke(); g.fillStyle=CC.text; g.textAlign='right'; g.fillText(fmtT(v),L-(mini?3:5),y+(mini?3:4)); });
    if(ymin<0){ g.strokeStyle=CC.zero; g.beginPath(); g.moveTo(L,Y(0)); g.lineTo(L+pw,Y(0)); g.stroke(); }
    g.strokeStyle=CC.frame; g.strokeRect(L,T,pw,ph);
    series.forEach(function(s){ g.strokeStyle=s.c; g.lineWidth=2; g.setLineDash(s.d||[]); g.beginPath(); var st0=false; s.v.forEach(function(v,i){ if(!isFinite(v)){ st0=false; return; } var x=X(sp.xs[i]), y=Y(v); if(!st0){ g.moveTo(x,y); st0=true; } else g.lineTo(x,y); }); g.stroke(); }); g.setLineDash([]);
    /* 現在値の縦線 */
    if(sp.vx>=Math.min(x0,x1)&&sp.vx<=Math.max(x0,x1)){ var xc=X(sp.vx); g.save(); g.setLineDash([5,4]); g.strokeStyle=CC.cursor; g.lineWidth=1.4; g.beginPath(); g.moveTo(xc,T); g.lineTo(xc,T+ph); g.stroke(); g.restore(); g.fillStyle=CC.cursor; g.textAlign=xc>L+pw-80?'right':'left'; g.font='bold '+FS+'px '+getComputedStyle(document.body).fontFamily; var ctx_=mini?' '+fmtN(sp.vx)+' ':' 現在 '+fmtN(sp.vx)+(dx.u?' '+dx.u:'')+' ', endL=series.length>1, cy_=endL? T+ph-6 : T+(mini?9:11); /* 線の右端の名前とぶつからないよう、名前を出すときは下に */ var tw_=g.measureText(ctx_).width, tx_=g.textAlign==='right'?xc-tw_:xc; g.save(); g.fillStyle=CC.bg||'rgba(255,255,255,.85)'; g.globalAlpha=.85; g.fillRect(tx_,cy_-FS,tw_,FS+3); g.restore(); g.fillText(ctx_,xc,cy_);
      series.forEach(function(s){ var cv_=interp(sp.xs,s.v,sp.vx,lx); s.cur=cv_; if(!isFinite(cv_)) return; g.fillStyle=CC.dot; g.beginPath(); g.arc(xc,Y(cv_),mini?3.6:5,0,7); g.fill(); g.fillStyle=s.c; g.beginPath(); g.arc(xc,Y(cv_),mini?2.6:3.6,0,7); g.fill(); }); }
    if(series.length>1){ /* 線の右端に組織名（凡例と色・線種だけで見分けなくてよいように。広い画面でも） */ var lb_=series.map(function(s){ var j=s.v.length-1; while(j>0&&!isFinite(s.v[j])) j--; return {n:s.n,c:s.c,y:Y(s.v[j]),y0:Y(s.v[j]),x0:X(sp.xs[j])}; }).sort(function(a,b){ return a.y-b.y; }); var gap_=mini?10:(W>=430?15:13); for(var q=1;q<lb_.length;q++) if(lb_[q].y-lb_[q-1].y<gap_) lb_[q].y=lb_[q-1].y+gap_; var yMax=T+ph-2; for(var q2=lb_.length-1;q2>=0;q2--){ var lim=q2===lb_.length-1? yMax : lb_[q2+1].y-gap_; if(lb_[q2].y>lim) lb_[q2].y=lim; } /* 下端からはみ出す名前は上へ詰める（重ならない） */ g.font='bold '+(mini?9:(W>=430?12.5:11))+'px '+getComputedStyle(document.body).fontFamily; g.textAlign='right'; lb_.forEach(function(o){ var t=o.n.replace(/（.*?）/g,'').replace(/\s*\(.*?\)/g,''); if(/^[\x00-\x7F]+$/.test(t)){ if(t.length>14){ var ws_=t.split(/[ \/]/), r_=ws_[0]; for(var wi=1;wi<ws_.length;wi++){ if((r_+' '+ws_[wi]).length>14) break; r_+=' '+ws_[wi]; } t=r_; } } else if(t.length>6) t=t.slice(0,6); /* 英語は単語の切れ目で短く */ var ty=Math.min(T+ph-2,Math.max(T+8,o.y-3)), tw=g.measureText(t).width, fs_=mini?9:(W>=430?12.5:11), xr_=L+pw-(mini?6:12); if(Math.abs((ty-fs_*0.35)-o.y0)>4){ /* 名前をずらしたときは線の端から名前の右端へ引き出し線 */ var lx_=xr_+2, ly_=ty-fs_*0.35; g.save(); g.strokeStyle=o.c; g.lineWidth=1; g.setLineDash([]); g.beginPath(); g.moveTo(Math.min(o.x0,L+pw)-1,o.y0); g.lineTo(lx_,ly_); g.stroke(); g.fillStyle=o.c; g.restore(); } g.lineJoin='round'; g.lineWidth=mini?3:5; g.strokeStyle=CC.dot; g.strokeText(t,xr_,ty); g.fillStyle=o.c; g.fillText(t,xr_,ty); }); g.lineWidth=1; }
    function showAt(best){ var s='<b>'+dx.n+' '+fmtN(sp.xs[best])+(dx.u?' '+dx.u:'')+'</b>：'+series.map(function(q){ return '<span style="color:'+q.c+'">■</span>'+q.n+' '+fmtN(q.v[best]); }).join('　'); note.innerHTML=s; }
    cv.onmousemove=function(e){ var rc=cv.getBoundingClientRect(), mx=e.clientX-rc.left; var best=0,bd=1e9; sp.xs.forEach(function(v,i){ var d=Math.abs(X(v)-mx); if(d<bd){bd=d;best=i;} }); chart.kbi=best; showAt(best); };
    cv.onkeydown=function(e){ var n=sp.xs.length, i=chart.kbi==null?Math.round(n/2):chart.kbi, st_=e.shiftKey?10:1; if(e.key==='ArrowRight') i=Math.min(n-1,i+st_); else if(e.key==='ArrowLeft') i=Math.max(0,i-st_); else if(e.key==='Home') i=0; else if(e.key==='End') i=n-1; else return; e.preventDefault(); chart.kbi=i; showAt(i); };
    cv.setAttribute('aria-label','コントラストのグラフ：横軸 '+dx.n+'、'+series.map(function(q){ return q.n+' は現在 '+fmtN(q.cur); }).join('、')+'。左右の矢印キーで値を読み上げます。');
    note.innerHTML=chartNote(series.length?series:null);
  } else {
    var dy=sp.yd, ly=dy.log&&sp.ys[0]>0, y0=sp.ys[0], y1=sp.ys[sp.ys.length-1]; function Y2(v){ return T+ph-(ly? Math.log(v/y0)/Math.log(y1/y0) : (v-y0)/(y1-y0))*ph; }
    var nx=sp.xs.length, ny=sp.ys.length, vals=D.pts.map(function(pt){ return metricVal(pt,keys,m); }); var vmin=Infinity,vmax=-Infinity; vals.forEach(function(v){ if(isFinite(v)){ vmin=Math.min(vmin,v); vmax=Math.max(vmax,v); } }); if(m!=='diff') vmin=Math.min(vmin,0); if(vmax===vmin) vmax=vmin+1;
    var cw=pw/nx, chh=ph/ny;
    for(var j=0;j<ny;j++) for(var i=0;i<nx;i++){ var v=vals[j*nx+i]; var t=isFinite(v)?(v-vmin)/(vmax-vmin):0; var c=LUT[Math.max(0,Math.min(255,Math.round(t*255)))]; g.fillStyle='rgb('+c[0]+','+c[1]+','+c[2]+')'; g.fillRect(L+i*cw,T+ph-(j+1)*chh,cw+0.6,chh+0.6); }
    ticks(y0,y1,ly).forEach(function(v){ var y=Y2(v); g.fillStyle=CC.text; g.textAlign='right'; g.fillText(fmtT(v),L-5,y+4); });
    g.save(); g.translate(11,T+ph/2); g.rotate(-Math.PI/2); g.textAlign='center'; g.fillStyle=CC.text2; g.fillText(dy.n+(dy.u?'（'+dy.u+'）':''),0,0); g.restore();
    g.strokeStyle=CC.frame; g.strokeRect(L,T,pw,ph);
    /* 現在値の十字 */
    var xc2=X(Math.min(Math.max(sp.vx,Math.min(x0,x1)),Math.max(x0,x1))), yc2=Y2(Math.min(Math.max(sp.vy,Math.min(y0,y1)),Math.max(y0,y1))); g.strokeStyle=CC.dot; g.lineWidth=2.5; g.beginPath(); g.moveTo(xc2,T); g.lineTo(xc2,T+ph); g.moveTo(L,yc2); g.lineTo(L+pw,yc2); g.stroke(); g.strokeStyle=CC.cursor; g.lineWidth=1; g.setLineDash([4,3]); g.stroke(); g.setLineDash([]); g.fillStyle=CC.cursor; g.beginPath(); g.arc(xc2,yc2,4.5,0,7); g.fill();
    /* カラーバー */
    var bx=L+pw+12; for(var k=0;k<ph;k++){ var c2=LUT[Math.round((1-k/ph)*255)]; g.fillStyle='rgb('+c2[0]+','+c2[1]+','+c2[2]+')'; g.fillRect(bx,T+k,12,1.2); } g.fillStyle=CC.text; g.textAlign='left'; g.fillText(fmtN(vmax),bx+15,T+8); g.fillText(fmtN(vmin),bx+15,T+ph);
    cv.onmousemove=function(e){ var rc=cv.getBoundingClientRect(), mx=e.clientX-rc.left, my=e.clientY-rc.top; var i=Math.floor((mx-L)/cw), j=Math.floor((T+ph-my)/chh); if(i<0||j<0||i>=nx||j>=ny) return; note.innerHTML='<b>'+dx.n+' '+fmtN(sp.xs[i])+'、'+dy.n+' '+fmtN(sp.ys[j])+'</b>：'+(m==='sigA'?'組織Aの信号':MET[m])+' '+fmtN(vals[j*nx+i]); };
    note.innerHTML=chartNote(null,vals,vmin,vmax);
  } }
function chartNote(series){ var D=chart.data, m=chart.metric, keys=D.keys; var nA=D.names[keys.indexOf(chart.A)], nB=D.names[keys.indexOf(chart.B)];
  var mm2=m==='sig'||m==='snr'?'cnr':m; var cur=metricVal(D.cur,keys,mm2); if(chart.mode==='curve'&&chart.spec){ var arr=D.pts.map(function(pt){ return metricVal(pt,keys,mm2); }); var iv=interp(chart.spec.xs,arr,chart.spec.vx,chart.spec.xd.log); if(isFinite(iv)) cur=iv; } else if(chart.mode==='map'&&chart.spec){ /* 最も近い格子点 */ var sp2=chart.spec, bi2=0,bd2=1e18; D.pts.forEach(function(pt,k){ var i=k%sp2.xs.length, j=Math.floor(k/sp2.xs.length); var d=Math.pow((sp2.xs[i]-sp2.vx)/(sp2.xs[sp2.xs.length-1]-sp2.xs[0]||1),2)+Math.pow((sp2.ys[j]-sp2.vy)/(sp2.ys[sp2.ys.length-1]-sp2.ys[0]||1),2); if(d<bd2){bd2=d;bi2=k;} }); cur=metricVal(D.pts[bi2],keys,mm2); } var s='現在の条件：'+(m==='sig'||m==='snr'?'CNR（'+nA+' 対 '+nB+'）':(m==='sigA'?'組織Aの信号':MET[m]))+' = <b>'+fmtN(cur)+'</b>'+'（組織の値から計算。見積もり・課題の判定は画像の値）';
  if(chart.mode==='curve'&&m!=='time'&&m!=='sar'){ var pts=D.pts.map(function(pt){ return metricVal(pt,keys,m==='sig'||m==='snr'?'cnr':m); }); var bi=-1,bv=-Infinity; pts.forEach(function(v,i){ var a=(m==='diff'||m==='ratio')?Math.abs(m==='ratio'?Math.log(v||1e-9):v):v; if(isFinite(a)&&a>bv){ bv=a; bi=i; } }); if(bi>=0) s+='　｜ グラフの範囲で最大になるのは '+pdefX(chart.xk).n+' ≈ '+fmtN(chart.spec.xs[bi]); }
  return s+'<br><span style="color:var(--rt-muted)">グラフ上にカーソルを置くと値を表示します。信号は磁場ずれ・k空間・雑音を除いた組織そのものの値です（画像の画素値とは少し異なります）。</span>'; }

/* ---------- 表 ---------- */
function tables(){ function cf(c){ if(c==='—'||!c) return ''; return '<span class="cf '+c+'">'+({o:'公開資料',c:'比較表',x:'要確認',"—":''}[c]||'')+'</span>'; }
  var VL=vlist(), h='<table class="data-table"><thead><tr><th>分類</th><th>名称</th><th>一般名</th>'+VL.map(function(vd){ return '<th>'+vd[1]+'</th>'; }).join('')+'</tr></thead><tbody>';
  MS.CATS.forEach(function(c){ MS.SEQS.filter(function(s){return s.cat===c[0];}).forEach(function(s){ h+='<tr><td>'+c[1]+'</td><td>'+s.n+'</td><td>'+s.gen+'</td>'+VL.map(function(vd){ return '<td>'+(s[vd[0]]||'—')+cf(s[vd[0]+'C'])+'</td>'; }).join('')+'</tr>'; }); });
  $('#nametbl').innerHTML=h+'</tbody></table>';
  var h2='<table class="data-table"><thead><tr><th>機能</th>'+VL.map(function(vd){ return '<th>'+vd[1]+'</th>'; }).join('')+'</tr></thead><tbody>'; MS.VENDOR_OPTS.forEach(function(r,ri){ var ex=(MS.VOPT_NAMES||[])[ri]||{}; h2+='<tr><td>'+r[0]+'</td>'+VL.map(function(vd){ var k=vd[0]; if(k==='sie') return '<td>'+r[1]+cf(r[2])+'</td>'; if(k==='can') return '<td>'+r[3]+cf(r[4])+'</td>'; var a=ex[k]; return '<td>'+(a?a[0]+cf(a[1]):'—')+'</td>'; }).join('')+'</tr>'; }); $('#opttbl').innerHTML=h2+'</tbody></table>';
  $('#namesrc').innerHTML=MS.NAME_SRC.concat(MS.VSRC||[]).map(function(s){ return '<li>'+s[0]+'：<a href="'+s[1]+'" target="_blank" rel="noopener">'+s[1]+'</a></li>'; }).join('');
  var t='<table class="data-table"><thead><tr><th>組織</th><th>T1 1.5T/3T (ms)</th><th>T2 (ms)</th><th>T2* (ms)</th><th>PD</th><th>ADC</th><th>脂肪分率</th><th>出典</th></tr></thead><tbody>';
  Object.keys(MS.TISSUES).forEach(function(k){ var x=MS.TISSUES[k]; if(!x.PD) return; t+='<tr><td>'+x.n+'</td><td>'+x.T1.join(' / ')+'</td><td>'+x.T2.join(' / ')+'</td><td>'+x.T2s.join(' / ')+'</td><td>'+x.PD+'</td><td>'+x.ADC+'</td><td>'+(x.ff?Math.round(x.ff*100)+'%':'')+'</td><td>'+x.src+'</td></tr>'; });
  $('#tisstbl').innerHTML=t+'</tbody></table>';
  $('#refs').innerHTML=MS.REFS.map(function(r){ return '<li>['+r.k+'] '+r.t+' PMID: <a href="https://pubmed.ncbi.nlm.nih.gov/'+r.pmid+'/" target="_blank" rel="noopener">'+r.pmid+'</a></li>'; }).join('');
  $('#about').innerHTML=MS.ABOUT; }
/* ---------- 初期化 ---------- */
function init(){ setTimeout(function(){ booted=true; },1500);
  if(window.ResizeObserver){ var po=document.querySelector('.pro-out'); if(po){ new ResizeObserver(function(){ document.documentElement.style.setProperty('--mobTop',(document.body.classList.contains('mob')?po.getBoundingClientRect().height:0)+'px'); }).observe(po); } }
  setTimeout(function(){ requestAnimationFrame(function(){ fitGrid(); if(!res) reserveBoxes(); toWorkspace0(); document.body.classList.remove('boot'); toWorkspace(); }); },0); /* 組み立てが終わるまで本文を見せない（読み込み時のずれを見せないため） */
  if(window.ResizeObserver){ var fro=new ResizeObserver(function(){ fitGrid(); }); ['#v-sim>.chapter-header','#protop','#mbar','.topbar'].forEach(function(q){ var n=document.querySelector(q); if(n) fro.observe(n); }); } tables(); try{ if(window.top!==window) $('#save').hidden=true; }catch(e){ $('#save').hidden=true; }
  $('#seqq').oninput=buildSeqList;
  $('#reset').onclick=function(){ newState(st.phantom,st.seq,true); }; initGroupTools(); mobSetup();
  (function(){ var ts=$('#themesel'); if(!ts) return; ts.value=document.documentElement.getAttribute('data-theme')||'standard'; ts.onchange=function(){ var v=ts.value; if(v==='standard') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme',v); try{ localStorage.setItem('mrisimTheme',v); }catch(e){} if(res&&view==='sim') show(res); }; })();
  ['#showK','#showLab','#color'].forEach(function(s){ $(s).onchange=function(){ if(res) show(res); }; });
  $('#auto').onclick=function(){ manualW=null; if(res) show(res); };
  $('#pin').onclick=function(){ if(!res) return; if(pinned){ pinned=null; $('#pin').textContent='比較用に固定'; show(res); return; } var c=$('#stage canvas'); var cc=el('canvas'); cc.width=c.width; cc.height=c.height; cc.getContext('2d').drawImage(c,0,0); pinned={c:cc,t:MS.SEQ[st.seq].n+'（'+res.outs[cur].name+'）',seq:st.seq,B0:st.B0,fs:st.fs,p:JSON.parse(JSON.stringify(st.p)),i:{T:res.info.T,snr:res.info.snr0,sar:res.info.sar,dx:res.info.dx,dy:res.info.dy,dz:res.info.dz}}; $('#pin').textContent='固定を解除'; show(res); };
  (function(){ var d=$('#psdbox'); if(d) d.addEventListener('toggle',function(){ if(d.open) psdDraw(); }); })();
  (function(){ var vt=document.querySelector('.pro-out .vtools'); if(!vt) return; var bc=el('button',{type:'button',id:'vchart','aria-pressed':'false'},'グラフを横に'); bc.onclick=toggleMini; vt.insertBefore(bc,vt.querySelector('#pin')); placeChart(); var b=el('button',{type:'button',id:'vmore','aria-expanded':'false'},'表示…'); b.onclick=function(){ var on=vt.classList.toggle('more'); b.setAttribute('aria-expanded',String(on)); }; vt.appendChild(b); })();
  (function(){ var w=$('#warns'); if(!w) return; function tg(){ if(!document.body.classList.contains('mob')) return; var o=w.classList.toggle('open'); w.setAttribute('aria-expanded',String(o)); } function cl(){ if(w.classList.contains('open')){ w.classList.remove('open'); w.setAttribute('aria-expanded','false'); } } document.addEventListener('pointerdown',function(e){ if(!w.contains(e.target)) cl(); },true); document.addEventListener('keydown',function(e){ if(e.key==='Escape') cl(); }); window.addEventListener('scroll',cl,{passive:true}); try{ new MutationObserver(cl).observe(document.body,{attributes:true,attributeFilter:['data-mtab','data-mode']}); }catch(e){} /* 欄の外を押す・Esc・スクロール・タブ切替で閉じる */ function a11y(){ if(document.body.classList.contains('mob')&&w.querySelector('li:not(.none)')){ /* 注意があるときだけボタンとして扱う */ w.setAttribute('tabindex','0'); w.setAttribute('role','button'); w.setAttribute('aria-expanded',String(w.classList.contains('open'))); w.setAttribute('aria-label',[].map.call(w.querySelectorAll('li:not(.none)'),function(li){ return li.textContent; }).join('。')); /* 名前は注意の本文すべて（2件目以降も読み上げる） */ } else { if(document.activeElement===w){ var nx=[].filter.call(document.querySelectorAll('button,input,select,a[href],[tabindex="0"]'),function(x){ return x!==w&&(w.compareDocumentPosition(x)&4)&&x.offsetParent!==null&&!x.disabled; })[0]; if(nx) nx.focus({preventScroll:true}); } /* フォーカス中に消えるときは次の部品へ */ w.removeAttribute('tabindex'); w.removeAttribute('role'); w.removeAttribute('aria-expanded'); w.removeAttribute('aria-label'); } } a11y(); warnsA11y=a11y; window.addEventListener('resize',a11y); w.addEventListener('click',tg); w.addEventListener('keydown',function(e){ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); tg(); } }); })(); /* スマホ：注意の欄はキーボード・読み上げでも開ける */
  (function(){ var n=document.querySelector('#v-sim>.notice'), h=document.querySelector('#v-sim>.chapter-header'); if(n&&h){ n.classList.add('inhero'); h.appendChild(n); } })();
  $('#share').onclick=function(){ syncHash0(); var u=location.href; function done(){ toast('条件つきのリンクをコピーしました'); } try{ if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(u).then(done,function(){ window.prompt('このリンクをコピーしてください',u); }); else window.prompt('このリンクをコピーしてください',u); }catch(e){ window.prompt('このリンクをコピーしてください',u); } };
  $('#save').onclick=function(){ var c=$('#stage canvas'); if(!c) return; var a=el('a',{href:c.toDataURL('image/png'),download:'mrisim_'+st.seq+'.png'}); document.body.appendChild(a); a.click(); a.remove(); };
  $('#menu').onclick=function(){ var v=$('#sidebar').classList.toggle('open'); $('#shade').classList.toggle('visible',v); $('#menu').setAttribute('aria-expanded',String(v)); };
  $('#shade').onclick=closeMenu;
  (function(){ var b=$('#sbtog'); if(!b) return; function set(v,save){ document.body.classList.toggle('sbhide',v); b.setAttribute('aria-pressed',String(v)); b.textContent=v?'メニューを出す':'メニューを隠す'; if(save){ try{ localStorage.setItem('mrisimSbHide',v?'1':''); }catch(e){} fitGrid(); if(res&&view==='sim') show(res); toWorkspaceNow(); } }
    var v0=window.innerWidth<2000&&window.innerWidth>760; /* PC では最初はメニューを隠して作業画面を広く（☰ や「メニューを出す」でいつでも出せる） */ try{ var sv=localStorage.getItem('mrisimSbHide'); if(sv!==null) v0=!!sv; }catch(e){} /* ノートPCでは最初からメニューを隠して画像を大きく */ set(v0,false); b.onclick=function(){ set(!document.body.classList.contains('sbhide'),true); }; })();
  var rz=null, rzW=window.innerWidth, rzH=window.innerHeight; window.addEventListener('resize',function(){ clearTimeout(rz); rz=setTimeout(function(){ var w=window.innerWidth, h=window.innerHeight, mob=document.body.classList.contains('mob'); if(w===rzW&&(mob||Math.abs(h-rzH)<2)) return; /* スマホのアドレスバーの出入り（高さだけの変化）では描き直さない */ rzW=w; rzH=h; fitGrid(); if(res&&view==='sim') show(res); },150); });
  var h=(location.hash||'').replace('#',''); var hp=h.split('&'), cpar=null; hp.slice(1).forEach(function(x){ if(x.indexOf('c=')===0) cpar=x.slice(2); }); h=hp[0];
  if(cpar){ var ok=false; try{ ok=applyShared(JSON.parse(b64d(cpar))); }catch(e){ ok=false; } if(ok) return; }
  if(!h&&!cpar) setTimeout(welcome,400);
  if(h==='mission'&&MS.MISSIONS) startMission((firstUnsolved()||MS.MISSIONS[0]).id); else if(h==='learn') startLearn(MS.LEARN[0].seq); else if(h==='names'||h==='tissue'||h==='about'){ newState('head','fse_t2'); setView(h); } else newState('head','fse_t2'); }
if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',init); else init();
/* はじめて開いた人へ：どこから始めるかを選ぶ（1回だけ） */
function welcome(){ try{ if(localStorage.getItem('mrisimWelcomed')) return; }catch(e){ return; } if(document.querySelector('.wlc')) return;
  var bg=el('div',{class:'wlc',role:'dialog','aria-modal':'true','aria-labelledby':'wlch'}), bx=el('div',{class:'wlcbox'}); bg.appendChild(bx);
  bx.appendChild(el('h2',{id:'wlch'},'どこから始めますか？'));
  function done(m){ try{ localStorage.setItem('mrisimWelcomed','1'); }catch(e){} bg.remove(); if(m) goMode(m); var f1=document.querySelector('#v-sim button:not([hidden]), #v-sim select'); if(f1) f1.focus({preventScroll:true}); }
  [['learn','勉強用で基本から','よく使う15のシーケンスを、コントラストを決めるパラメータにしぼって学びます'],['mission','課題に挑戦','学生〜エキスパートの4レベル・28題。条件を満たすと自動で判定します'],['expert','自由に触る（エキスパート）','60のシーケンスと、ほぼすべてのパラメータ']].forEach(function(x,i){
    var b=el('button',{type:'button',class:'wlcopt'+(i===0?' first':'')}); b.appendChild(el('b',{},x[1])); b.appendChild(el('span',{},x[2])); b.onclick=function(){ done(x[0]==='expert'?null:x[0]); }; bx.appendChild(b); });
  bx.appendChild(el('p',{class:'wlcnote'},'あとから左のメニュー（スマホは「目次」）でいつでも切り替えられます。'));
  bg.addEventListener('click',function(e){ if(e.target===bg) done(null); }); document.addEventListener('keydown',function k(e){ if(e.key==='Escape'&&bg.parentNode){ done(null); document.removeEventListener('keydown',k); } });
  var bgEls=[].filter.call(document.body.children,function(n){ return n!==bg&&n.tagName!=='SCRIPT'; }); bgEls.forEach(function(n){ n.inert=true; }); var _rm=bg.remove.bind(bg); bg.remove=function(){ bgEls.forEach(function(n){ n.inert=false; }); _rm(); }; /* 案内の外へ Tab で抜けないように */
  document.body.appendChild(bg); var f0=bx.querySelector('button'); if(f0) f0.focus({preventScroll:true}); }
/* 「?」：押すと説明の吹き出し（スマホでは title が出ず、label の中なので数値欄に入ってしまうため） */
document.addEventListener('click',function(e){ var d=e.target.closest&&e.target.closest('#sqdesc,.notice.inhero'); if(d&&window.innerWidth>=1200) d.classList.toggle('open'); });
(function(){ function up(){ document.body.classList.remove('dragging'); } document.addEventListener('pointerdown',function(e){ if(e.target.closest&&e.target.closest('.pro-params,#stage')) document.body.classList.add('dragging'); },true); window.addEventListener('pointerup',up,true); window.addEventListener('pointercancel',up,true); })(); /* スライダーを動かしている間は薄くしない */
(function(){ var tip=null; function hide(){ if(tip){ tip.remove(); tip=null; } }
  document.addEventListener('click',function(e){ var q=e.target.closest&&e.target.closest('.q'); if(!q){ if(tip&&!e.target.closest('.qtip')) hide(); return; }
    e.preventDefault(); e.stopPropagation(); var t=q.getAttribute('title')||q.dataset.tip||''; if(!t) return; if(q.getAttribute('title')){ q.dataset.tip=t; q.removeAttribute('title'); }
    var same=tip&&tip._q===q; hide(); if(same) return;
    tip=el('div',{class:'qtip',role:'tooltip'},t); tip._q=q; document.body.appendChild(tip); var r=q.getBoundingClientRect(), w=Math.min(320,window.innerWidth-16); tip.style.maxWidth=w+'px';
    var tw=tip.offsetWidth, th=tip.offsetHeight, x=Math.max(8,Math.min(window.innerWidth-tw-8,r.left+r.width/2-tw/2)), y=r.top-th-6; if(y<8) y=r.bottom+6; /* 上に出して、下のスライダーを隠さない */ tip.style.left=x+'px'; tip.style.top=y+'px'; },true);
  window.addEventListener('scroll',hide,true); document.addEventListener('keydown',function(e){ if(e.key==='Escape') hide(); }); })();

/* ---------- スマートフォン用の画面（幅 760px 以下） ----------
   画像と見積もりを上に固定し、下のタブで「部位／パラメータ／グラフ／詳細」を切り替える */
var MQ=window.matchMedia?window.matchMedia('(max-width:760px)'):null, mtab='params', mobHome=null;
function mobSetup(){ var on=!!(MQ&&MQ.matches); document.body.classList.toggle('simview',view==='sim'); var was=document.body.classList.contains('mob'); document.body.classList.toggle('mob',on);
  var v=$('#v-sim'), out=document.querySelector('.pro-out'), lc=$('#learncard'), pp=document.querySelector('.pro-params');
  if(on && !mobHome){ mobHome={out:[out.parentNode,out.nextSibling], lc:[lc.parentNode,lc.nextSibling]}; v.insertBefore(out,v.firstChild); pp.insertBefore(lc,pp.firstChild);
    if(!$('#mtabs')) buildMtabs(); setMtab(mtab,true); }
  else if(!on && mobHome){ mobHome.out[0].insertBefore(out,mobHome.out[1]); mobHome.lc[0].insertBefore(lc,mobHome.lc[1]); mobHome=null; document.body.removeAttribute('data-mtab'); }
  placeChart(); placeMissionBar();
  if(was!==on && res && view==='sim') show(res); }
function buildMtabs(){ var nav=el('nav',{id:'mtabs','aria-label':'表示の切り替え'});
  [['setup','部位・病変'],['params','パラメータ'],['chart','グラフ'],['info','詳細']].forEach(function(t){ var b=el('button',{type:'button','data-t':t[0]},t[1]); b.onclick=function(){ setMtab(t[0]); }; nav.appendChild(b); });
  document.body.appendChild(nav); }
function setMtab(t,quiet){ mtab=t; document.body.setAttribute('data-mtab',t); document.querySelectorAll('#mtabs button').forEach(function(b){ b.setAttribute('aria-pressed',String(b.getAttribute('data-t')===t)); });
  if(!quiet) window.scrollTo({top:0,behavior:'instant'});
  if(t==='chart' && res){ try{ drawChart(); }catch(e){} } }
if(MQW){ var pmb=function(){ placeMissionBar(); }; if(MQW.addEventListener) MQW.addEventListener('change',pmb); else if(MQW.addListener) MQW.addListener(pmb); }
if(MQ){ if(MQ.addEventListener) MQ.addEventListener('change',mobSetup); else if(MQ.addListener) MQ.addListener(mobSetup); }

/* ---------- パルスシーケンス図 ---------- */
function psdDraw(){ var box=$('#psdbox'), cv=$('#psdcv'); if(!box||!cv) return; if(!MS.drawPSD||!res||!res.info){ box.hidden=true; return; } box.hidden=false; if(!box.open) return;
  var sq=MS.SEQ[st.seq], W=cv.clientWidth||440, H=Math.round(Math.max(230,Math.min(320,W*0.62))), cs=getComputedStyle(document.documentElement); function v(n,d){ var x=cs.getPropertyValue(n).trim(); return x||d; }
  var CC=chartColors(), dark=(document.documentElement.getAttribute('data-theme')==='dark');
  var col={bg:v('--ch-bg','#fff'),text:CC.text,grid:CC.grid}; if(dark){ col.rf='#ff7b6b'; col.gss='#6cb6ff'; col.gpe='#6ee07a'; col.gro='#c99cff'; col.adc='#cfcfcf'; col.sig='#cfcfcf'; col.accent='#ffb347'; }
  var r; try{ r=MS.drawPSD(cv,sq,res.info.p||st.p,st,{colors:col,dpr:window.devicePixelRatio||1,width:W,height:H}); }catch(e){ console.error(e); box.hidden=true; return; }
  cv.style.height=H+'px'; var nt=(r&&r.notes)||[]; cv.setAttribute('aria-label','パルスシーケンス図：'+sq.n+(nt.length?'。'+nt.join('、'):'')); }

/* ---------- 2条件の比較（並べる／スライダー／差分） ---------- */
var cmpMode='side', cmpPos=50;
function cmpView(stg,P){ if(cmpMode==='side'&&document.body.classList.contains('mob')) cmpMode='slider'; var sz=[parseFloat(P.c.style.width)||P.c.width,parseFloat(P.c.style.height)||P.c.height];
  var bar=el('div',{class:'cmpbar',role:'radiogroup','aria-label':'比較の見せ方'}); [['side','並べる'],['slider','スライダー'],['diff','差分']].forEach(function(m){ var b=el('button',{type:'button',role:'radio','data-m':m[0],'aria-checked':String(cmpMode===m[0]),class:cmpMode===m[0]?'on':''},m[1]); b.onclick=function(){ cmpMode=m[0]; show(res); }; bar.appendChild(b); });
  stg.insertBefore(bar,stg.firstChild);
  var c2=el('canvas'); c2.width=pinned.c.width; c2.height=pinned.c.height; c2.getContext('2d').drawImage(pinned.c,0,0); c2.setAttribute('role','img'); c2.setAttribute('aria-label','固定した画像：'+pinned.t);
  if(cmpMode==='side'){ var w2=el('div',{class:'cv'}); var s2=cssSize(); c2.style.width=s2[0]+'px'; c2.style.height=s2[1]+'px'; w2.appendChild(c2); w2.appendChild(el('div',{class:'lab',html:'固定：'+pinned.t})); stg.appendChild(w2); return; }
  if(cmpMode==='slider'){ c2.style.width=sz[0]+'px'; c2.style.height=sz[1]+'px'; c2.className='cmpover'; P.wrap.appendChild(c2);
    var ln=el('div',{class:'cmpline'}); P.wrap.appendChild(ln); P.wrap.appendChild(el('div',{class:'cmptag l'},'固定')); P.wrap.appendChild(el('div',{class:'cmptag r'},'いま'));
    function setPos(v){ cmpPos=v; c2.style.clipPath='inset(0 '+(100-v)+'% 0 0)'; ln.style.left=v+'%'; }
    var rg=el('input',{type:'range',min:0,max:100,step:1,value:cmpPos,class:'cmprange','aria-label':'左：固定した画像、右：いまの画像。境目の位置'}); rg.style.width=sz[0]+'px'; rg.oninput=function(){ setPos(+rg.value); }; stg.appendChild(rg); setPos(cmpPos);
    P.wrap.addEventListener('pointerdown',function(e){ if(!e.shiftKey) return; var r=P.wrap.getBoundingClientRect(); rg.value=Math.round((e.clientX-r.left)/r.width*100); setPos(+rg.value); }); return; }
  /* 差分：同じ大きさのときだけ。|いま − 固定| を 4 倍に強調 */
  if(c2.width!==P.c.width||c2.height!==P.c.height){ stg.appendChild(el('p',{class:'cmpmsg'},'画素数（マトリクスやFOV）が違うため、差分は出せません。「並べる」か「スライダー」で比べてください。')); return; }
  var a=P.c.getContext('2d').getImageData(0,0,P.c.width,P.c.height), b=c2.getContext('2d').getImageData(0,0,c2.width,c2.height), d=new ImageData(a.width,a.height), sum=0;
  for(var i=0;i<a.data.length;i+=4){ var x=(a.data[i]+a.data[i+1]+a.data[i+2])/3-(b.data[i]+b.data[i+1]+b.data[i+2])/3; sum+=Math.abs(x); var v=Math.min(255,Math.abs(x)*4); if(x>=0){ d.data[i]=v; d.data[i+1]=v*0.55; d.data[i+2]=0; } else { d.data[i]=0; d.data[i+1]=v*0.6; d.data[i+2]=v; } d.data[i+3]=255; }
  var c3=el('canvas'); c3.width=a.width; c3.height=a.height; c3.getContext('2d').putImageData(d,0,0); var s3=cssSize(); c3.style.width=s3[0]+'px'; c3.style.height=s3[1]+'px'; c3.setAttribute('role','img'); c3.setAttribute('aria-label','差分画像：いまの方が明るい所は橙、暗い所は青');
  var mobD=document.body.classList.contains('mob'); if(mobD){ c3.style.width=sz[0]+'px'; c3.style.height=sz[1]+'px'; P.wrap.style.display='none'; /* スマホは画像の場所に差分を出す（上の固定欄を伸ばさない） */ } var w3=el('div',{class:'cv'}); w3.appendChild(c3); w3.appendChild(el('div',{class:'lab',html:'差分（いま − 固定）×4<br>橙：いまが明るい　青：いまが暗い'})); w3.appendChild(el('div',{class:'lab2',html:'平均の差 '+(sum/(a.data.length/4)/2.55).toFixed(1)+' %'})); stg.appendChild(w3); }
function cmpTable(){ var box=$('#cmptab'); if(!box) return; if(!pinned||!res||!res.info){ box.hidden=true; box.innerHTML=''; return; } box.hidden=false; box.innerHTML='';
  var t=el('table',{class:'opttab cmpt'}); var cap=el('caption',{},'固定した条件といまの違い'); t.appendChild(cap); var hd=el('tr'); ['','固定','いま'].forEach(function(x){ hd.appendChild(el('th',{scope:'col'},x)); }); t.appendChild(hd);
  function row(n,x,y){ var tr=el('tr'); tr.appendChild(el('th',{scope:'row'},n)); tr.appendChild(el('td',{},x)); tr.appendChild(el('td',{class:x!==y?'chg':''},y)); t.appendChild(tr); }
  if(pinned.seq!==st.seq) row('シーケンス',MS.SEQ[pinned.seq].n,MS.SEQ[st.seq].n); if(pinned.B0!==st.B0) row('静磁場',pinned.B0+' T',st.B0+' T'); if((pinned.fs||'none')!==(st.fs||'none')) row('脂肪抑制',pinned.fs||'なし',st.fs||'なし');
  var ks={}; Object.keys(pinned.p).concat(Object.keys(st.p)).forEach(function(k){ ks[k]=1; }); var nd=0;
  Object.keys(ks).forEach(function(k){ var d=MS.PDEF[k]; if(!d||k==='dim3') return; var a=pinned.p[k], b=st.p[k]; if(a===b||a===undefined||b===undefined) return; nd++; row(d.n,optFmt(k,a),optFmt(k,b)); });
  var i=res.info, q=pinned.i; row('撮像時間',mmss(q.T),mmss(i.T)); row('SNR（固定を100）','100',Math.round(i.snr0/q.snr*100)+''); row('ボクセル',MS.fmt(q.dx)+'×'+MS.fmt(q.dy)+'×'+MS.fmt(q.dz),MS.fmt(i.dx)+'×'+MS.fmt(i.dy)+'×'+MS.fmt(i.dz)); row('SAR',(q.sar||0).toFixed(0)+' %',(i.sar||0).toFixed(0)+' %');
  box.appendChild(t); if(!nd&&pinned.seq===st.seq) box.appendChild(el('p',{class:'optnote'},'パラメータはまだ同じです。何か動かすと、ここに違いが出ます。')); }

/* スマホ：画像の右に数値の代わりにグラフを出す */
var miniOn=false; try{ miniOn=localStorage.getItem('mrisimMini')==='1'; }catch(e){}
function placeChart(){ var cv=$('#chartcv'), slot=$('#minichart'), note=$('#chartnote'); if(!cv||!slot||!note) return; var want=miniOn&&document.body.classList.contains('mob');
  document.body.classList.toggle('minichart',want); slot.hidden=!want;
  if(want&&cv.parentNode!==slot){ slot.appendChild(cv); } else if(!want&&cv.parentNode===slot){ note.parentNode.insertBefore(cv,note); }
  var b=$('#vchart'); if(b){ b.textContent=want?'数値を横に':'グラフを横に'; b.setAttribute('aria-pressed',String(want)); }
  if(chart.data) drawChart(); }
function toggleMini(){ miniOn=!miniOn; try{ localStorage.setItem('mrisimMini',miniOn?'1':'0'); }catch(e){} placeChart(); if(miniOn) toast('グラフの横軸は、最後に動かしたパラメータに合わせて変わります'); }

/* ---------- 「〜を優先して最適化」 ---------- */
var oworker=null, optJob=0, optUndo=null, optBusy=false;
function optWorker(){ if(oworker||!wsrc) return oworker; try{ oworker=new Worker(URL.createObjectURL(new Blob([wsrc],{type:'text/javascript'}))); oworker.onmessage=function(e){ if(e.data.id!==optJob) return; optBusy=false; optButtons(); if(e.data.err){ console.error(e.data.err); optShow({ok:false,msg:'計算でエラーが出ました'}); return; } optShow(e.data.r); }; }catch(e){ oworker=null; } return oworker; }
function optPanel(){ var box=$('#optbox'); if(!box) return; box.hidden=!(mode==='expert'&&MS.OPT_GOALS&&st&&MS.SEQ[st.seq].k!=='mrs'); if(box.hidden) return;
  if(!box.dataset.init){ box.dataset.init='1'; var c0=true; try{ c0=localStorage.getItem('mrisimOptOpen')!=='1'; }catch(e){} box.classList.toggle('closed',c0); var oh=box.querySelector('.opth'); if(oh){ oh.setAttribute('role','button'); oh.setAttribute('tabindex','0'); oh.setAttribute('aria-expanded',String(!c0)); var tg=function(){ var c=box.classList.toggle('closed'); oh.setAttribute('aria-expanded',String(!c)); try{ localStorage.setItem('mrisimOptOpen',c?'':'1'); }catch(e){} }; oh.onclick=tg; oh.onkeydown=function(e){ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); tg(); } }; } }
  var row=$('#optbtns'); if(row.childNodes.length) return; MS.OPT_GOALS.forEach(function(g){ var b=el('button',{type:'button','data-goal':g.id,title:g.d},g.n); b.onclick=function(){ runOpt(g.id); }; row.appendChild(b); }); }
function optButtons(){ document.querySelectorAll('#optbtns button').forEach(function(b){ b.disabled=optBusy; }); }
function runOpt(gid){ if(optBusy) return; var g=MS.OPT_MAP[gid], sq=MS.SEQ[st.seq]; var snap=JSON.parse(JSON.stringify(st));
  var opt={keys:visibleParams(sq),A:chart.A,B:chart.B,out:cur||0}; optJob++; optBusy=true; optButtons();
  var rb=$('#optres'); rb.hidden=false; rb.innerHTML=''; rb.appendChild(el('p',{class:'optwait'},g.n+'：探しています…'));
  var w=optWorker(); if(w) w.postMessage({type:'opt',id:optJob,st:snap,goal:gid,opt:opt});
  else { setTimeout(function(){ var r; try{ r=MS.optimize(snap,gid,opt); }catch(e){ r={ok:false,msg:'計算でエラーが出ました'}; } optBusy=false; optButtons(); optShow(r); },10); } }
function optFmt(k,v){ var d=MS.PDEF[k]; return (+v).toFixed(d&&d.step<1?(d.step<0.1?4:1):0).replace(/\.?0+$/,function(m){ return m.indexOf('.')===0?'':m; })+(d&&d.u?' '+d.u:''); }
function optShow(r){ var rb=$('#optres'); rb.hidden=false; rb.innerHTML=''; var g=MS.OPT_MAP[r.goal];
  if(!r.ok){ rb.appendChild(el('p',{},r.msg||'最適化できませんでした')); return; }
  if(!r.changes.length){ rb.appendChild(el('p',{},g.n+'：いまの条件がすでに、制約の範囲で一番よい状態です。')); return; }
  rb.appendChild(el('p',{class:'optttl'},g.n+'：提案'));
  var ul=el('ul',{class:'optchg'}); r.changes.forEach(function(c){ ul.appendChild(el('li',{},MS.PDEF[c.k].n+'：'+optFmt(c.k,c.from)+' → '+optFmt(c.k,c.to))); }); rb.appendChild(ul);
  var b=r.before, a=r.after, t=el('table',{class:'opttab'}); var hd=el('tr'); ['','いま','提案'].forEach(function(x){ hd.appendChild(el('th',{},x)); }); t.appendChild(hd);
  function row(n,x,y,good){ var tr=el('tr'); tr.appendChild(el('th',{},n)); tr.appendChild(el('td',{},x)); var td=el('td',{class:good==null?'':(good?'up':'down')},y); tr.appendChild(td); t.appendChild(tr); }
  row('撮像時間',mmss(b.T),mmss(a.T),a.T<b.T-0.05?true:(a.T>b.T+0.05?false:null));
  row('SNR（いまを100）','100',Math.round(a.snr/b.snr*100)+'',a.snr>b.snr*1.005?true:(a.snr<b.snr*0.995?false:null));
  if(b.cnr>0) row('CNR（いまを100）','100',Math.round(a.cnr/b.cnr*100)+'',a.cnr>b.cnr*1.005?true:(a.cnr<b.cnr*0.995?false:null));
  row('ボクセル体積',b.vox.toFixed(2)+' mm³',a.vox.toFixed(2)+' mm³',a.vox<b.vox*0.98?true:(a.vox>b.vox*1.02?false:null));
  row('SAR',b.sar.toFixed(0)+' %',a.sar.toFixed(0)+' %',a.sar<b.sar-0.5?true:(a.sar>b.sar+0.5?false:null)); rb.appendChild(t);
  rb.appendChild(el('p',{class:'optnote'},g.d+' 画像の見え方（ボケ・折り返し・加速によるノイズむら）は、適用して画像で確かめてください。'));
  var bx=el('div',{class:'sim-presets'}); var ap=el('button',{type:'button',class:'primary'},'この提案を適用'); ap.onclick=function(){ optUndo=JSON.parse(JSON.stringify(st.p)); Object.keys(r.p).forEach(function(k){ st.p[k]=r.p[k]; }); lastChanged=r.changes[0].k; buildParams(); schedule(); optApplied(g); };
  var no=el('button',{type:'button'},'やめる'); no.onclick=function(){ rb.hidden=true; rb.innerHTML=''; }; bx.appendChild(ap); bx.appendChild(no); rb.appendChild(bx); }
function optApplied(g){ var rb=$('#optres'); rb.innerHTML=''; rb.appendChild(el('p',{},g.n+'：提案を適用しました。')); var bx=el('div',{class:'sim-presets'}); var u=el('button',{type:'button'},'元に戻す'); u.onclick=function(){ if(!optUndo) return; st.p=optUndo; optUndo=null; buildParams(); schedule(); rb.hidden=true; rb.innerHTML=''; toast('元の条件に戻しました'); }; bx.appendChild(u); rb.appendChild(bx); toast('提案を適用しました'); }

/* ---------- 条件をリンクで共有（URL の # の後ろに状態を入れる） ---------- */
function b64e(x){ return btoa(unescape(encodeURIComponent(x))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''); }
function b64d(x){ x=x.replace(/-/g,'+').replace(/_/g,'/'); while(x.length%4) x+='='; return decodeURIComponent(escape(atob(x))); }
function encodeState(){ if(!st) return ''; var d=MS.defaultState(st.phantom,st.seq,null), o={}, pd={};
  Object.keys(st.p).forEach(function(k){ if(JSON.stringify(st.p[k])!==JSON.stringify(d.p[k])) pd[k]=st.p[k]; });
  Object.keys(st).forEach(function(k){ if(k==='phantom'||k==='seq'||k==='p'||typeof st[k]==='function') return; if(JSON.stringify(st[k])!==JSON.stringify(d[k])) o[k]=st[k]; });
  var obj={v:1,m:mode,ph:st.phantom,sq:st.seq}; if(Object.keys(pd).length) obj.p=pd; if(Object.keys(o).length) obj.o=o; if(mode==='mission'&&mission) obj.mi=mission.id;
  if(chart&&chart.xk) obj.c={x:chart.xk,m:chart.metric,a:chart.A,b:chart.B,md:chart.mode}; if(cur) obj.i=cur; return b64e(JSON.stringify(obj)); }
var shT=null; function syncHash(){ clearTimeout(shT); shT=setTimeout(syncHash0,400); }
function syncHash0(){ if(view!=='sim'||!st) return; setHash((mode==='learn'?'learn':mode==='mission'?'mission':'expert')+'&c='+encodeState()); }
function applyShared(obj){ if(!obj||!MS.SEQ[obj.sq]||!MS.PHANTOMS[obj.ph]) return false;
  if(obj.m==='mission'&&obj.mi&&MS.MISSION_MAP&&MS.MISSION_MAP[obj.mi]) startMission(obj.mi);
  else if(obj.m==='learn'&&MS.LEARN_MAP[obj.sq]) startLearn(obj.sq);
  else { mode='expert'; newState(obj.ph,obj.sq); }
  if(st.phantom!==obj.ph){ st.phantom=obj.ph; }
  if(obj.o) Object.keys(obj.o).forEach(function(k){ st[k]=obj.o[k]; }); if(obj.p) Object.keys(obj.p).forEach(function(k){ st.p[k]=obj.p[k]; }); if(obj.o&&obj.o.B0) B0pref=obj.o.B0;
  if(obj.c){ chart.xk=obj.c.x; chart.metric=obj.c.m; chart.A=obj.c.a; chart.B=obj.c.b; if(obj.c.md) chart.mode=obj.c.md; }
  if(typeof obj.i==='number') cur=obj.i; refInfo();
  buildPhantomSel(); buildSys(); buildLesions(); buildSeqList(); buildParams(); seqCard(); learnCard(); schedule(); if(mrec) mrec.changes=-1; return true; }
var warnsA11y=null; var toastT=null; function toast(t){ var d=$('#toast'); if(!d){ d=el('div',{id:'toast',role:'status','aria-live':'polite'}); document.body.appendChild(d); } d.textContent=t; d.classList.add('on'); clearTimeout(toastT); toastT=setTimeout(function(){ d.classList.remove('on'); },2200); }

/* ---------- 課題モード（自動判定・ヒント・記録） ---------- */
var mission=null, mrec=null, mhint=0, openLv={}, booted=false;
var LVN={'学生':'学生レベル','基礎':'基礎レベル','応用':'応用レベル','エキスパート':'エキスパートレベル'};
function lvProgress(lv){ var sv=solvedSet(), ms=MS.MISSIONS.filter(function(M){ return M.lv===lv; }); return {n:ms.length, done:ms.filter(function(M){ return sv[M.id]; }).length, next:(ms.filter(function(M){ return !sv[M.id]; })[0]||ms[0])}; }
function loadRecs(){ try{ return JSON.parse(localStorage.getItem('mrisimMissionLog')||'[]'); }catch(e){ return []; } }
function saveRecs(a){ try{ localStorage.setItem('mrisimMissionLog',JSON.stringify(a.slice(-1000))); }catch(e){} }
function solvedSet(){ var s={}; loadRecs().forEach(function(r){ if(r.solved) s[r.id]=true; }); return s; }
function endAttempt(){ if(mrec&&!mrec.saved){ mrec.saved=true; var a=loadRecs(); a.push({id:mrec.id,start:new Date(mrec.start).toISOString(),solved:!!mrec.solved,time:Math.round(((mrec.solved?mrec.tSolve:Date.now())-mrec.start)/1000),hints:mrec.hints,changes:Math.max(0,mrec.changes),quiz:mrec.quiz||0,B0:st&&st.B0}); saveRecs(a); } }
function startMission(id){ var M=MS.MISSION_MAP[id]; if(!M) return; endAttempt(); mission=M; mode='mission';
  st=MS.defaultState(M.ph,M.seq,null); st.B0=M.B0||B0pref; st.les={}; if(M.les) Object.keys(M.les).forEach(function(k){ st.les[k]=M.les[k]; }); if(M.popt) Object.keys(M.popt).forEach(function(k){ st.popt[k]=M.popt[k]; });
  if(M.init){ if(M.init.p) Object.keys(M.init.p).forEach(function(k){ st.p[k]=M.init.p[k]; }); if(M.init.st) Object.keys(M.init.st).forEach(function(k){ st[k]=M.init.st[k]; }); }
  if(booted&&!document.body.classList.contains('mob')&&!document.body.classList.contains('wsfull')) setTimeout(function(){ var b=$('#mbar'); if(b&&!b.hidden){ var r=b.getBoundingClientRect(); if(r.top<0||r.top>window.innerHeight*0.6) b.scrollIntoView({behavior:'smooth',block:'start'}); } },80);
  mrec={id:M.id,start:Date.now(),hints:0,changes:-1,solved:false,quiz:0}; mhint=0; quizOK=false; quizTry=0; if(document.body.classList.contains('mob')&&typeof setMtab==='function') setMtab('params',true);
  chart.follow=true; chart.hide={}; lastChanged=null; prevRes=null; manualW=null; cur=0; refInfo(); defaultAB();
  buildPhantomSel(); buildSys(); buildLesions(); buildSeqList(); buildParams(); seqCard(); learnCard(); schedule(); focusMissionGroups(); (function(){ var u=document.createElement('ul'); critsOf(mission).forEach(function(c){ var li=document.createElement('li'); li.className='ng'; li.textContent='✗'+c.label; u.appendChild(li); }); mstat(0,critsOf(mission).length,false,u); })(); /* 判定欄の場所を先に取る */ toWorkspaceNow(); }
function missionCard(box){ var M=mission; $('#protop').classList.remove('one'); box.hidden=false; box.innerHTML=''; var c1=el('div',{class:'mcol1'}), c2=el('div',{class:'mcol2'}), c3=el('div',{class:'mcol3'}); box.appendChild(c1); box.appendChild(c2); box.appendChild(c3); var root=box; box=c1;
  var lvb=el('div',{class:'mlvsel',role:'group','aria-label':'課題のレベル'}); (MS.MISSION_LEVELS||[]).forEach(function(lv){ var pr=lvProgress(lv); if(!pr.n) return; var b=el('button',{type:'button',class:lv===M.lv?'on':'','aria-pressed':String(lv===M.lv)}); b.appendChild(document.createTextNode(LVN[lv]||lv)); b.appendChild(el('small',{},pr.done+'/'+pr.n)); b.onclick=function(){ if(lv!==M.lv) startMission(lvProgress(lv).next.id); }; lvb.appendChild(b); }); box.appendChild(lvb);
  var ms_=MS.MISSIONS.filter(function(x){ return x.lv===M.lv; }), qi=ms_.indexOf(M)+1;
  var h=el('h2',{},'課題：'+M.title); box.appendChild(h); box.appendChild(el('p',{class:'mlv'},(LVN[M.lv]||M.lv)+' '+qi+'/'+ms_.length+'　·　'+MS.SEQ[M.seq].n+'　·　'+(st.B0)+' T'));
  box.appendChild(el('p',{class:'mgoal'},M.goal)); box=c2; quizBox(box,M); var ul=el('ul',{id:'mcrit',class:'mcrit','aria-live':'polite'}); critsOf(M).forEach(function(c){ ul.appendChild(el('li',{},c.label)); }); box.appendChild(ul);
  var hb=el('div',{id:'mhints',class:'mhints'}); box.appendChild(hb); box.appendChild(el('div',{id:'mresult'})); box=c3;
  var row=el('div',{class:'sim-presets'}); var b1=el('button',{type:'button',id:'mhintbtn'},'ヒントを見る（0/'+mHints(M).length+'）'); b1.onclick=function(){ if(mhint>=mHints(M).length) return; mhint++; if(mrec&&!mrec.solved) mrec.hints++; renderHints(); if(mhint===1&&M.keys){ var f=document.querySelector('#params .mhl'); if(f&&document.body.classList.contains('mob')) setTimeout(function(){ f.scrollIntoView({behavior:'smooth',block:'center'}); },350); } };
  var b2=el('button',{type:'button'},'最初からやり直す'); b2.onclick=function(){ startMission(M.id); };
  var b3=el('button',{type:'button'},'記録を書き出す（CSV）'); b3.onclick=exportRecs; var b4=el('button',{type:'button',class:'mquit'},'課題をやめる'); b4.onclick=function(){ quitMission(); }; row.appendChild(b1); row.appendChild(b2); row.appendChild(b3); row.appendChild(b4); box.appendChild(row);
  renderHints(); placeMissionBar(); }
/* PC の課題：課題カードを作業画面のすぐ上に横長の帯で置く */
var MQW=window.matchMedia?window.matchMedia('(min-width:1200px) and (min-height:680px)'):null, mbarRO=null;
function placeMissionBar(){ var lc=$('#learncard'), bar=$('#mbar'), top=$('#protop'); if(!lc||!bar||!top) return; var mob=document.body.classList.contains('mob');
  var want=!mob && mode==='mission' && !!mission && !!(MQW&&MQW.matches) && view==='sim';
  if(want){ if(lc.parentNode!==bar) bar.appendChild(lc); bar.hidden=false; top.classList.add('one'); document.body.classList.add('mbar');
    if(!mbarRO&&window.ResizeObserver){ mbarRO=new ResizeObserver(function(){ document.documentElement.style.setProperty('--mbarH',bar.offsetHeight+'px'); }); mbarRO.observe(bar); } document.documentElement.style.setProperty('--mbarH',bar.offsetHeight+'px'); }
  else { if(!mob && lc.parentNode===bar) top.insertBefore(lc,top.firstChild); bar.hidden=true; document.body.classList.remove('mbar'); document.documentElement.style.setProperty('--mbarH','0px'); } }

/* 帯の中だけで、追加された内容が見えるようにスクロール（ページは動かさない） */
function barReveal(e){ var col=e&&e.closest&&e.closest('#mbar .mcol2'); if(!col) return; var r=e.getBoundingClientRect(), c=col.getBoundingClientRect(); if(r.bottom>c.bottom||r.top<c.top) col.scrollTop+= (r.top-c.top)-4; }
function mHints(M){ var ks=M.keys||[]; if(!ks.length) return M.hints; return ['動かすパラメータ：'+ks.map(keyName).join('・')+'（パラメータ欄に印をつけました）'].concat(M.hints); }
function keyName(k){ if(k==='fs') return '脂肪抑制'; if(k==='resp') return '呼吸'; if(k==='satband') return '空間飽和パルス'; if(k==='vat') return 'VAT'; if(k==='semac') return 'SEMAC'; var d=MS.PDEF[k]; return d?d.n:k; }
function markMissionKeys(){ document.querySelectorAll('.sim-control.mhl,.chk.mhl').forEach(function(e){ e.classList.remove('mhl'); }); if(mode!=='mission'||!mission||mhint<1||!mission.keys) return;
  mission.keys.forEach(function(k){ var e=document.querySelector('#params [data-k="'+k+'"]'); if(!e) return; e.classList.add('mhl'); var sec=e.closest('.pgrp'); if(sec&&sec.classList.contains('closed')) setClosed(sec,false); }); }
function renderHints(){ var M=mission, hb=$('#mhints'); if(!hb||!M) return; var H=mHints(M); hb.innerHTML=''; for(var i=0;i<mhint;i++) hb.appendChild(el('p',{class:'mhint'+(i===0&&M.keys?' keys':'')},'ヒント '+(i+1)+'：'+H[i])); var lastH=hb.lastChild; var b=$('#mhintbtn'); if(b){ b.textContent='ヒントを見る（'+mhint+'/'+H.length+'）'; b.disabled=mhint>=H.length; } markMissionKeys(); if(mhint&&typeof lastH!=='undefined'&&lastH) barReveal(lastH); }
function missionEval(){ if(mode!=='mission'||!mission||!res||!res.outs||!res.outs[0]||!res.outs[0].data) return; var M=mission, i=res.info, cm=medians(res,res.outs[0]), air=airMean(res,res.outs[0]);
  var E={st:st,p:i.p,info:i,T:i.T,sar:i.sar,snr:i.snr0/(snrRef||i.snr0)*100,wrap:i.wrap||0,readEPI:i.readEPI||0,csPix:Math.abs(MS.FAT_PPM*42.577*st.B0/((i.p&&i.p.bw)||st.p.bw)),
    sig:function(k){ return cm[k]?cm[k].v:0; }, cnr:function(a,b){ return Math.abs((cm[a]?cm[a].v:0)-(cm[b]?cm[b].v:0))*i.snr0; },
    bg:function(ref){ var r=cm[ref||'muscle']; return r&&r.v>0? 100*air/r.v : 0; }, quiz:quizOK};
  lastE=E;
  var all=true, ul=$('#mcrit'); if(!ul) return; ul.innerHTML='';
  critsOf(M).forEach(function(c){ var r; try{ r=c.f(E)||{}; }catch(e){ r={ok:false,v:'—'}; } if(!r.ok) all=false; var li=el('li',{class:r.ok?'ok':'ng'}); li.appendChild(el('span',{class:'mk','aria-hidden':'true'},r.ok?'✓':'✗')); li.appendChild(document.createTextNode(c.label+(r.v!==''&&r.v!=null?'（いま '+r.v+'）':''))); li.setAttribute('aria-label',(r.ok?'達成：':'未達成：')+c.label); ul.appendChild(li); });
  mstat(critsOf(M).length-ul.querySelectorAll('li.ng').length,critsOf(M).length,all,ul);
  var rb=$('#mresult'); if(!rb) return;
  if(all){ var first=!!(mrec&&!mrec.solved); if(mrec&&!mrec.solved){ mrec.solved=true; mrec.tSolve=Date.now(); endAttempt(); buildSeqList(); toast('課題クリア！'); }
    var t=mrec?Math.round((mrec.tSolve-mrec.start)/1000):0; rb.innerHTML=''; var d=el('div',{class:'mdone'}); d.appendChild(el('b',{},'クリア！')); d.appendChild(el('span',{},'　所要時間 '+Math.floor(t/60)+':'+('0'+t%60).slice(-2)+'・ヒント '+(mrec?mrec.hints:0)+' 回・変更 '+(mrec?Math.max(0,mrec.changes):0)+' 回'));
    d.appendChild(el('p',{},M.expl)); var sv2=solvedSet(), same=MS.MISSIONS.filter(function(x){ return x.lv===M.lv; }), nx=same.slice(same.indexOf(M)+1).concat(same.slice(0,same.indexOf(M))).filter(function(x){ return !sv2[x.id]; })[0];
    if(nx){ var bn=el('button',{type:'button'},'次の課題へ：'+nx.title); bn.onclick=function(){ startMission(nx.id); }; d.appendChild(bn); } var ms=$('#mstat .msact'); if(ms&&nx){ var bx=el('button',{type:'button',class:'msnext'},document.body.classList.contains('mob')?'次へ →':'次の課題へ →'); bx.onclick=function(){ startMission(nx.id); }; ms.appendChild(bx); }
    else { var L=MS.MISSION_LEVELS, nl=L[L.indexOf(M.lv)+1]; d.appendChild(el('p',{class:'mlvdone'},(LVN[M.lv]||M.lv)+'の課題をすべてクリアしました！')); if(nl){ var bl=el('button',{type:'button'},(LVN[nl]||nl)+'へ進む'); bl.onclick=function(){ startMission(lvProgress(nl).next.id); }; d.appendChild(bl); } } rb.appendChild(d); if(first) setTimeout(function(){ barReveal(d); },30); }
  else rb.innerHTML=''; }
/* 課題を終えて、いまの条件のままエキスパート用へ */
function quitMission(silent){ if(mode!=='mission') return; endAttempt(); mode='expert'; mission=null; mrec=null; mhint=0; mstatHide();
  var c=$('#learncard'); if(c){ c.hidden=true; c.innerHTML=''; } placeMissionBar(); $('#protop').classList.add('one');
  if(!silent){ seqCard(); learnCard(); buildSeqList(); buildParams(); schedule(); toast('課題を終了しました'); } setHash('expert'); }

function mstat(ok,n,all,ul){ var b=$('#mstat'); if(!b){ var host=$('#metrics'); if(!host) return; b=el('div',{id:'mstat',class:'mstat'}); host.parentNode.insertBefore(b,host); }
  var open=b.classList.contains('open'); b.hidden=false; b.className='mstat'+(all?' done':'')+(open?' open':''); b.innerHTML='';
  /* 1行目：達成状況（押すと一覧を開く／閉じる）と、次の課題へ。2行目以降：条件（1件1行）・ヒント・解説。高さは固定（PC）／開いたときは重ねて表示（スマホ） */
  var head=el('div',{class:'mshead'}); var hd=el('button',{type:'button',class:'mshd','aria-expanded':String(open),title:'条件の一覧を開く／閉じる'},(all?'✓ '+ok+'/'+n+' クリア':'課題 '+ok+'/'+n+' 達成')); hd.appendChild(el('span',{class:'mscaret','aria-hidden':'true'},open?' ▴':' ▾')); hd.onclick=function(){ var o=b.classList.toggle('open'); hd.setAttribute('aria-expanded',String(o)); var c=hd.querySelector('.mscaret'); if(c) c.textContent=o?' ▴':' ▾'; }; head.appendChild(hd); head.appendChild(el('span',{class:'msact'})); b.appendChild(head);
  var dp=el('div',{class:'msdrop'}); b.appendChild(dp);
  if(ul){ var l=el('ul',{class:'msl'}); [].forEach.call(ul.children,function(li){ l.appendChild(el('li',{class:li.className,title:li.textContent},li.textContent)); }); dp.appendChild(l); }
  var M=mission; if(M&&!all&&$('#mhintbtn')){ var H=mHints(M); if(mhint>0){ for(var hi=0;hi<mhint;hi++) dp.appendChild(el('p',{class:'mslast'+(hi<mhint-1?' msold':''),title:H[hi]},'ヒント '+(hi+1)+'：'+H[hi])); } /* 閉じているときは最新のヒント1行、開くと全部の全文 */ if(mhint<H.length){ var hb=el('button',{type:'button',class:'mshint'},'ヒント（'+mhint+'/'+H.length+'）'); hb.onclick=function(){ var x=$('#mhintbtn'); if(x) x.click(); b.classList.add('open'); missionEval(); }; /* ヒントを出したら全文を開いて見せる */ (document.body.classList.contains('mob')?dp:head.querySelector('.msact')).appendChild(hb); } }
  if(M&&all&&M.expl){ dp.appendChild(el('p',{class:'mslast msshort',title:M.expl},String(M.expl).split('。')[0]+'。')); dp.appendChild(el('p',{class:'mslast msfull'},String(M.expl))); }
  requestAnimationFrame(function(){ if(b.classList.contains('open')||document.body.classList.contains('mob')) return; var lim=dp.getBoundingClientRect().bottom+1, n=0; [].forEach.call(dp.querySelectorAll('.msl li, p.mslast'),function(x){ if(x.offsetParent!==null&&x.getBoundingClientRect().bottom>lim) n++; }); if(n){ var mo=el('button',{type:'button',class:'msmore',title:'すべて表示'},'＋'+n+' ▾'); mo.onclick=function(){ hd.click(); }; var ac=head.querySelector('.msact'); ac.insertBefore(mo,ac.firstChild); } }); /* 欄に入りきらない条件・ヒントの数を見出しに（押すと全部を重ねて表示） */ }
(function(){ function cl(){ var b=$('#mstat'); if(b&&b.classList.contains('open')){ b.classList.remove('open'); var h=b.querySelector('.mshd'); if(h){ h.setAttribute('aria-expanded','false'); var c=h.querySelector('.mscaret'); if(c) c.textContent=' ▾'; } } } document.addEventListener('pointerdown',function(e){ var b=$('#mstat'); if(b&&!b.contains(e.target)) cl(); },true); document.addEventListener('keydown',function(e){ if(e.key==='Escape') cl(); }); })(); /* 課題の欄：外を押す・Esc で閉じる */
function mstatHide(){ var b=$('#mstat'); if(b) b.hidden=true; }

/* 体の外（空気）の平均信号：ゴーストや雑音が多いほど上がる */
function airMean(r,o){ var S=r.S, lab=r.labC, s=0, n=0; for(var q=0;q<S*S;q++){ if(lab[q]===0){ s+=o.data[q]; n++; } } return n? s/n : 0; }
var lastE=null;
/* 課題の「この画像の問題は？」（選択式） */
var quizOK=false, quizTry=0;
function critsOf(M){ return M.quiz? [{label:'アーチファクトの種類を答える（①）',f:function(E){ return {v:'',ok:!!E.quiz}; }}].concat(M.crit) : M.crit; }
function quizBox(box,M){ if(!M.quiz) return; var Q=M.quiz, d=el('div',{class:'mquiz'}); d.appendChild(el('p',{class:'mq'},'① '+Q.q));
  var row=el('div',{class:'mqopts',role:'group'}); Q.opts.forEach(function(t,i){ var b=el('button',{type:'button',class:quizOK&&i===Q.a?'ok':''},t); b.onclick=function(){ if(quizOK) return; quizTry++; if(mrec) mrec.quiz=quizTry; if(i===Q.a){ quizOK=true; b.classList.add('ok'); fb.textContent='正解：'+Q.why; fb.className='mqfb ok'; missionEval(); } else { b.classList.add('ng'); b.disabled=true; fb.textContent='ちがいます。画像をもう一度よく見てください。'; fb.className='mqfb ng'; } }; row.appendChild(b); });
  d.appendChild(row); var fb=el('p',{class:'mqfb'+(quizOK?' ok':'')},quizOK?'正解：'+Q.why:''); d.appendChild(fb); d.appendChild(el('p',{class:'mq'},'② 条件を変えて減らしてください。')); box.appendChild(d); }

function exportRecs(){ var a=loadRecs(); var rows=[['id','level','title','start','solved','time_s','hints','changes','quiz_tries','B0']]; a.forEach(function(r){ var M=MS.MISSION_MAP[r.id]; rows.push([r.id,M?M.lv:'',M?M.title:'',r.start,r.solved?1:0,r.time,r.hints,r.changes,r.quiz||'',r.B0||'']); });
  var csv='﻿'+rows.map(function(r){ return r.map(function(x){ x=String(x==null?'':x); var Q=String.fromCharCode(34); return (x.indexOf(Q)>=0||x.indexOf(',')>=0||x.indexOf('\n')>=0)?Q+x.split(Q).join(Q+Q)+Q:x; }).join(','); }).join('\n');
  var url=URL.createObjectURL(new Blob([csv],{type:'text/csv'})); var l=el('a',{href:url,download:'mrisim_missions.csv'}); document.body.appendChild(l); l.click(); l.remove(); setTimeout(function(){ URL.revokeObjectURL(url); },2000); }
window.addEventListener('pagehide',function(){ endAttempt(); });

/* ---------- パラメータ群の開閉 ---------- */
function saveClosed(){ try{ localStorage.setItem('mrisimClosedGroups',JSON.stringify(closedG)); }catch(e){} }
/* 課題：動かすパラメータを含まない見出しは閉じておく（初心者が迷わないように。開けばすべて使える） */
function focusMissionGroups(){ if(mode!=='mission'||!mission||!mission.keys||!(mission.lv==='学生'||mission.lv==='基礎')) return; var secs=[].slice.call(document.querySelectorAll('#params .pgrp')); if(!secs.length) return;
  var ks=mission.keys, found=ks.filter(function(k){ return document.querySelector('#params [data-k="'+k+'"]'); }); if(found.length!==ks.length) return;
  secs.forEach(function(sec){ var has=ks.some(function(k){ return sec.querySelector('[data-k="'+k+'"]'); }); sec.classList.toggle('closed',!has); var h=sec.querySelector('button.grp'); if(h) h.setAttribute('aria-expanded',String(has)); }); }
function setClosed(sec,c){ var t=sec.getAttribute('data-t'); sec.classList.toggle('closed',c); var h=sec.querySelector('button.grp'); if(h) h.setAttribute('aria-expanded',String(!c)); if(c) closedG[t]=1; else delete closedG[t]; }
function grpCounts(){ document.querySelectorAll('#params .pgrp').forEach(function(sec){ var n=sec.querySelector('.sim-controls').children.length; var c=sec.querySelector('.gcnt'); if(c) c.textContent=n?'（'+n+'）':''; }); }
function grpBadges(){ if(!st) return; var key=st.phantom+'|'+st.seq; if(defPcache.key!==key){ try{ defPcache={key:key,p:MS.defaultState(st.phantom,st.seq,null).p}; }catch(e){ defPcache={key:key,p:{}}; } }
  var def=defPcache.p||{}; document.querySelectorAll('#params .pgrp').forEach(function(sec){ var n=0; sec.querySelectorAll('label.sim-control[data-k]').forEach(function(lb){ var k=lb.dataset.k; if(def[k]===undefined||st.p[k]===undefined) return; if(typeof def[k]==='number'? Math.abs(def[k]-st.p[k])>1e-9 : String(def[k])!==String(st.p[k])) n++; }); var b=sec.querySelector('.gbadge'); if(b) b.textContent=n?'変更 '+n:''; }); }
function initGroupTools(){ var a=$('#gopen'), b=$('#gclose'); if(a) a.onclick=function(){ document.querySelectorAll('#params .pgrp').forEach(function(s){ setClosed(s,false); }); saveClosed(); }; if(b) b.onclick=function(){ document.querySelectorAll('#params .pgrp').forEach(function(s){ setClosed(s,true); }); saveClosed(); }; }

/* ---------- k空間の充填（模式図・エキスパート用） ---------- */
var kfOpen=true;
function kfillSafe(){ var b=$('#kfill'), f=b&&b.contains(document.activeElement); kfill(); if(b){ b.style.minHeight=''; if(f){ var sm=b.querySelector('summary'); if(sm) sm.focus({preventScroll:true}); } } }
function kfill(){ var box=$('#kfill'); if(!box) return; var sq=MS.SEQ[st.seq];
  if(mode==='learn'||!res||!res.info||sq.k==='mrs'){ box.hidden=true; return; }
  box.hidden=false; box.style.minHeight=box.offsetHeight+'px'; box.innerHTML='';
  var i=res.info, p=i.p||st.p, k=sq.timeAs||sq.k, d3=sq.dim==='3D';
  var R=i.R||1, Rz=i.Rz||1, CS=i.CS||1, pf=p.pf||1, pfz=p.pfz||1, ny=Math.max(8,Math.round(p.ny||128)), nz=Math.max(1,Math.round(p.npart||1));
  var epi=/^(dwi|dti|bold|dsc)$/.test(k)||!!sq.epi, fse=/^(fse|ir|dixon_tse|map_t2)$/.test(k), ss=/^(ssfse|mrcp2d)$/.test(k);
  var rad=null; if(k==='ute') rad='ute'; else if(st.seq==='starvibe') rad='spoke'; else if(i.radial) rad=(fse||ss||k==='fse3d')?'blade':'spoke';
  var gr=(st.pimode==='grappa'), acs=gr?24:0;
  var det=el('details',{class:'kfill'}); if(kfOpen) det.open=true; det.ontoggle=function(){ kfOpen=det.open; };
  det.appendChild(el('summary',{},'k空間の充填（模式図）'));
  var row=el('div',{class:'kfrow'}); det.appendChild(row); box.appendChild(det);
  var W=170, dpr=2, cv=el('canvas',{width:W*dpr,height:W*dpr}); cv.style.width=W+'px'; cv.style.height=W+'px'; row.appendChild(cv);
  var tx=el('div',{class:'kftxt'}); row.appendChild(tx);
  var g=cv.getContext('2d'); g.scale(dpr,dpr); g.fillStyle='#0b1620'; g.fillRect(0,0,W,W);
  var pad=12, A=W-2*pad, x0=pad, y0=pad;
  function col(t){ var cs=[[253,230,138],[52,211,153],[43,179,168],[59,130,246],[139,92,246]]; t=Math.max(0,Math.min(1,t)); var u=t*(cs.length-1), a=Math.floor(u), f=u-a, c1=cs[a], c2=cs[Math.min(cs.length-1,a+1)]; return 'rgb('+[0,1,2].map(function(j){ return Math.round(c1[j]+(c2[j]-c1[j])*f); }).join(',')+')'; }
  var rng=(function(a){ return function(){ a|=0; a=a+0x6D2B79F5|0; var t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; })(7);
  function vdKeep(u,frac){ /* 可変密度ランダム（中心は全取得） */ if(Math.abs(u)<0.08) return true; var c=frac; return rng()<Math.min(1,c*2.2*Math.pow(1-Math.min(1,Math.abs(u)),1.6)+0.02); }
  function axes(lx,ly){ g.strokeStyle='rgba(255,255,255,.18)'; g.lineWidth=0.6; g.beginPath(); g.moveTo(x0,y0+A/2); g.lineTo(x0+A,y0+A/2); g.moveTo(x0+A/2,y0); g.lineTo(x0+A/2,y0+A); g.stroke();
    g.fillStyle='rgba(255,255,255,.55)'; g.font='9px sans-serif'; g.fillText(ly,2,9); g.fillText(lx,W-14,W-3); }
  var pfTxt=function(v){ var e=v*8; return Math.abs(e-Math.round(e))<0.01? Math.round(e)+'/8' : MS.fmt(v); };
  var lines=[], legend='';
  if(rad){
    axes('kx','ky'); var cx=x0+A/2, cy=y0+A/2, rr=A/2;
    if(rad==='blade'){ var etl=p.etl||Math.min(ny,24); var nb=Math.max(6,Math.min(24,Math.round(ny*Math.PI/2/etl))); var w=Math.max(3,A*etl/ny);
      for(var b=0;b<nb;b++){ var th=Math.PI*b/nb; g.save(); g.translate(cx,cy); g.rotate(th); g.fillStyle=col(b/(nb-1)).replace('rgb','rgba').replace(')',',.22)'); g.strokeStyle=col(b/(nb-1)); g.lineWidth=0.7; g.fillRect(-rr,-w/2,2*rr,w); g.strokeRect(-rr,-w/2,2*rr,w); g.restore(); }
      lines.push('ブレード（短冊）'+nb+' 枚を回転させて埋める（BLADE／JET）'); lines.push('1ブレード＝1エコートレイン（ETL '+etl+'）。中心を毎回通るので動きに強い'); legend='色＝取得順'; }
    else { var ns=rad==='ute'?48:40, ga=111.246*Math.PI/180;
      for(var s2=0;s2<ns;s2++){ var th2=(rad==='ute')? s2*2*Math.PI/ns : s2*ga; g.strokeStyle=col(s2/(ns-1)); g.lineWidth=0.8; g.beginPath(); if(rad==='ute'){ g.moveTo(cx,cy); } else g.moveTo(cx-rr*Math.cos(th2),cy-rr*Math.sin(th2)); g.lineTo(cx+rr*Math.cos(th2),cy+rr*Math.sin(th2)); g.stroke(); }
      if(rad==='ute'){ lines.push('中心から外へ放射状に読む（中心出し）'); lines.push('TE を極短にできる。3D では球状に埋める'); }
      else { lines.push('放射状のスポーク（黄金角で回転）'+(st.seq==='starvibe'||d3?'＋スライス方向は直交（stack-of-stars）':'')); lines.push('中心を毎回通るので体動が平均化される'); }
      legend='色＝取得順（図は本数を間引き）'; }
  }
  else if(d3){
    axes('kz','ky'); var Ny=Math.min(ny,36), Nz=Math.min(nz,36), sy=ny/Ny, sz=nz/Nz, dy=A/Ny, dz=A/Nz, acsY=gr?Math.max(2,Math.round(acs/sy)):0, acsZ=gr?Math.max(2,Math.round(acs/sz)):0, n3=0, tot=0;
    var frac=1/(R*Rz*CS);
    for(var r=0;r<Ny;r++) for(var c=0;c<Nz;c++){ tot++; var yy=r-Ny/2+0.5, zz=c-Nz/2+0.5; var uy=yy/(Ny/2), uz=zz/(Nz/2);
      var miss=(Ny-1-r)<(1-pf)*Ny-1e-9 || c<(1-pfz)*Nz-1e-9; var cen=gr&&Math.abs(yy)<acsY/2&&Math.abs(zz)<acsZ/2; var on;
      if(miss) on=false; else if(CS>1) on=vdKeep(Math.hypot(uy,uz)/1.2,frac); else if(cen) on=true; else { var ry=Math.round(yy-0.5), cz=Math.round(zz-0.5); on=(((cz%Rz)+Rz)%Rz===0) && ((((ry+(st.caipi&&Rz>1?Math.round(cz/Rz):0))%R)+R)%R===0); }
      var px=x0+(c+0.5)*dz, py=y0+(r+0.5)*dy;
      if(on){ n3++; g.fillStyle=cen?'#fde68a':'#2bb3a8'; g.beginPath(); g.arc(px,py,Math.max(0.9,Math.min(dy,dz)*0.36),0,7); g.fill(); }
      else { g.fillStyle=miss?'rgba(255,255,255,.05)':'rgba(255,255,255,.14)'; g.fillRect(px-0.5,py-0.5,1,1); } }
    var tot3=ny*nz, acq3=Math.round(ny*(1+(p.pos||0)/100)*pf*nz*(1+(p.sos||0)/100)*pfz/(R*Rz*CS));
    lines.push('ky×kz '+ny+'×'+nz+'＝'+tot3.toLocaleString()+' 点中 約 '+acq3.toLocaleString()+' 点を取得（1/'+MS.fmt(tot3/Math.max(1,acq3))+'）');
    var a=[]; if(R>1||Rz>1) a.push('並列 '+R+'×'+Rz+(st.caipi&&Rz>1?'（CAIPIでずらす）':'')+(gr?'・中心 ACS':'')); if(CS>1) a.push('圧縮センシング×'+MS.fmt(CS)+'（可変密度ランダム）'); if(pf<1) a.push('部分フーリエ '+pfTxt(pf)); if(pfz<1) a.push('スライス部分フーリエ '+pfTxt(pfz));
    if(/fse3d|ncmra_fbi|mrcp/.test(k)&&p.etl) a.push('1エコートレインで '+p.etl+' 点'); if(/mprage|mp2rage/.test(k)) a.push('1回の反転ごとに ky 1列分（'+nz+' 点）');
    lines.push(a.length?a.join('・'):'全点を取得（加速なし）'); legend='点＝取得した位相エンコード（ky・kz）'+(gr?'　黄＝ACS':'')+'　図は間引き表示';
  }
  else {
    axes('kx','ky'); var N=Math.min(ny,64), s=ny/N, dyr=A/N, acsR=gr?Math.max(2,Math.round(acs/s)):0, frac2=1/(R*CS), seq=[], rows=[];
    for(var r2=0;r2<N;r2++){ var L=(N-1-r2)*s, yy2=r2-N/2+0.5, u=yy2/(N/2); var miss2=L<(1-pf)*ny-1e-9; var cen2=gr&&Math.abs(yy2)<acsR/2; var on2;
      if(miss2) on2=false; else if(CS>1) on2=vdKeep(u,frac2); else if(cen2) on2=true; else on2=((Math.round(yy2-0.5)%R)+R)%R===0;
      rows.push({r:r2,L:L,on:on2,miss:miss2,cen:cen2}); if(on2) seq.push(r2); }
    var order=seq.slice().reverse(); /* 下（−ky）から上へ */
    var segs=Math.max(1,p.seg||1);
    if(epi && segs>1){ for(var q=1;q<segs;q++){ var xx=x0+A*q/segs; g.strokeStyle='rgba(255,255,255,.25)'; g.setLineDash([2,2]); g.beginPath(); g.moveTo(xx,y0); g.lineTo(xx,y0+A); g.stroke(); } g.setLineDash([]); }
    var xa=x0, xb=x0+A; if(epi&&segs>1){ var mid=Math.floor(segs/2); xa=x0+A*mid/segs; xb=x0+A*(mid+1)/segs; }
    rows.forEach(function(o){ var y=y0+(o.r+0.5)*dyr; if(!o.on){ g.strokeStyle=o.miss?'rgba(255,255,255,.04)':'rgba(255,255,255,.12)'; g.lineWidth=0.6; g.setLineDash([1.5,2.5]); g.beginPath(); g.moveTo(x0,y); g.lineTo(x0+A,y); g.stroke(); g.setLineDash([]); return; }
      var t=0; if(fse&&p.etl){ var etl=p.etl, grp=Math.max(1,ny/etl), g0=Math.floor(o.L/grp), gc=Math.floor((ny/2)/grp), nc=Math.max(0,Math.round(p.te/p.esp)-1); var e=((g0-gc+nc)%etl+etl)%etl; t=etl>1?e/(etl-1):0; }
      else t=order.length>1? order.indexOf(o.r)/(order.length-1) : 0;
      g.strokeStyle=o.cen&&!fse&&!ss&&!epi?'#fde68a':col(t); g.lineWidth=Math.max(0.8,Math.min(2.2,dyr*0.55)); g.beginPath(); g.moveTo(xa,y); g.lineTo(xb,y); g.stroke(); });
    if(epi){ /* ジグザグの軌跡 */ g.strokeStyle='rgba(255,255,255,.55)'; g.lineWidth=0.6; g.beginPath(); order.forEach(function(r3,j){ var y=y0+(r3+0.5)*dyr; var L0=j%2? xb:xa, L1=j%2? xa:xb; if(j===0) g.moveTo(L0,y); else g.lineTo(L0,y); g.lineTo(L1,y); }); g.stroke(); }
    /* 部分フーリエの省略域 */
    if(pf<1){ var yb=y0+A*pf; g.fillStyle='rgba(0,0,0,.35)'; g.fillRect(x0,yb,A,y0+A-yb); g.fillStyle='rgba(255,255,255,.6)'; g.font='9px sans-serif'; g.fillText('部分フーリエで省略',x0+4,Math.min(y0+A-3,yb+11)); }
    /* 中心ライン（コントラストを決める） */
    g.fillStyle='#fff'; g.beginPath(); var yc=y0+A/2; g.moveTo(x0-2,yc); g.lineTo(x0-8,yc-3.5); g.lineTo(x0-8,yc+3.5); g.fill();
    var acq=Math.round(ny*(1+(p.pos||0)/100)*pf/(R*CS));
    lines.push('ky '+ny+' 本中 約 '+acq+' 本を取得'+(p.pos?'（位相オーバーサンプリング '+p.pos+'% 込み）':''));
    var a2=[]; if(R>1) a2.push('並列×'+R+(gr?'（中心 ACS '+acs+' 本）':'')); if(CS>1) a2.push('圧縮センシング×'+MS.fmt(CS)); if(pf<1) a2.push('部分フーリエ '+pfTxt(pf)); if((p.sms||1)>1) a2.push('SMS×'+p.sms+'（同時に'+p.sms+'枚、図には出ない）');
    if(fse&&p.etl){ a2.push('ETL '+p.etl+'・ショット '+Math.ceil(acq/p.etl)); legend='色＝エコー番号（黄＝早い→紫＝遅い）。中心（▶）のエコーが実効TE '+MS.fmt(p.te)+' ms'; }
    else if(ss){ a2.push('1回の励起で全ラインを順に取得'); legend='色＝取得順（黄＝早い→紫＝遅い）。中心（▶）が TE '+MS.fmt(p.te)+' ms'; }
    else if(epi){ a2.push('1回の励起でジグザグに '+(i.etlEPI||acq)+' 本'+(segs>1?'・読出し方向を '+segs+' 分割（図は中央の分割）':'')); legend='線＝ジグザグの軌跡、色＝取得順。中心（▶）が TE '+MS.fmt(p.te)+' ms'; }
    else if(/cine|lge/.test(k)){ a2.push('1心拍ごとに '+(p.vps||(k==='lge'?25:12))+' 本ずつ'); legend='色＝取得順'; }
    else { a2.push('1TR に1本ずつ順に取得'); legend='色＝取得順'+(gr?'　黄＝ACS':''); }
    lines.push(a2.join('・')); if(s>1) legend+='　図はライン数を間引いて表示';
  }
  lines.forEach(function(t,j){ tx.appendChild(el('div',{class:j?'':'kfmain'},t)); }); if(legend) tx.appendChild(el('div',{class:'kfleg'},legend));
}
window.__mrisimTest=function(f){ return f({newState:newState,buildParams:buildParams,schedule:schedule,getSt:function(){return st;},setMode:function(m){mode=m;},startMission:startMission,lastE:function(){ return lastE; },setQuiz:function(v){ quizOK=v; }}); };

})();

(function sbResize(){ var MIN=200,MAX=560,DEF=300,root=document.documentElement,g=document.getElementById('sbgrip'); if(!g) return;
  function setW(w,save){ w=Math.max(MIN,Math.min(MAX,Math.min(w,window.innerWidth-420)||MIN)); root.style.setProperty('--sbw',Math.round(w)+'px'); g.setAttribute('aria-valuenow',String(Math.round(w))); if(save){ try{ localStorage.setItem('mrisimSbw',String(Math.round(w))); }catch(e){} } }
  var w0=window.innerWidth<1500?236:DEF; try{ var v=parseInt(localStorage.getItem('mrisimSbw'),10); if(v) w0=v; }catch(e){} setW(w0,false);
  g.setAttribute('aria-valuemin',String(MIN)); g.setAttribute('aria-valuemax',String(MAX));
  var drag=false;
  g.addEventListener('pointerdown',function(e){ drag=true; g.setPointerCapture(e.pointerId); document.body.classList.add('sbdrag'); e.preventDefault(); });
  g.addEventListener('pointermove',function(e){ if(drag) setW(e.clientX,false); });
  function end(){ if(!drag) return; drag=false; document.body.classList.remove('sbdrag'); setW(parseInt(getComputedStyle(root).getPropertyValue('--sbw'),10),true); window.dispatchEvent(new Event('resize')); }
  g.addEventListener('pointerup',end); g.addEventListener('pointercancel',end);
  g.addEventListener('dblclick',function(){ setW(DEF,true); window.dispatchEvent(new Event('resize')); });
  g.addEventListener('keydown',function(e){ var c=parseInt(getComputedStyle(root).getPropertyValue('--sbw'),10); if(e.key==='ArrowLeft'){ setW(c-20,true); e.preventDefault(); } else if(e.key==='ArrowRight'){ setW(c+20,true); e.preventDefault(); } else if(e.key==='Home'){ setW(DEF,true); e.preventDefault(); } });
})();
