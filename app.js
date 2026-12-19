'use strict';

const app=document.getElementById('app');
let bank=[],round=[],answers=[],pos=0,mode='exam',retry=false,finished=true,deadline=0,ticker=null,feedback=false;

function el(tag,text,cls){
 const n=document.createElement(tag);
 if(text!==undefined)n.textContent=text;
 if(cls)n.className=cls;
 return n;
}

function add(tag,text,cls,parent=app){
 const n=el(tag,text,cls);
 parent.append(n);
 return n;
}

function btn(text,fn,cls,parent=app){
 const b=add('button',text,cls,parent);
 b.type='button';
 b.onclick=fn;
 return b;
}

function clear(){
 app.classList.remove('quiz-active');
 app.replaceChildren();
 window.scrollTo(0,0);
}

function shuffle(items){
 const a=[...items];
 for(let i=a.length-1;i>0;i--){
  const j=Math.floor(Math.random()*(i+1));
  [a[i],a[j]]=[a[j],a[i]];
 }
 return a;
}

function stopTimer(){
 clearInterval(ticker);
 ticker=null;
}

function remaining(){
 return Math.max(0,Math.ceil((deadline-Date.now())/1000));
}

function tick(){
 if(finished||retry||mode!=='exam')return;
 const s=remaining();
 const t=document.getElementById('timer');
 if(t)t.textContent=`残り ${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;
 if(!s)result(true);
}

async function load(){
 try{
  const r=await fetch('questions.json',{cache:'no-cache'});
  if(!r.ok)throw Error('fetch');
  bank=await r.json();
  if(!Array.isArray(bank)||bank.length!==300||
     new Set(bank.map(q=>q.id)).size!==300||
     bank.some(q=>typeof q.q!=='string'||
     typeof q.a!=='boolean'||typeof q.e!=='string')){
   throw Error('data');
  }
  home();
 }catch(e){
  clear();
  add('h2','問題を読み込めませんでした');
  add('p','Webサーバー経由で開いてください。通信環境もご確認ください。');
  btn('再読み込み',load);
 }
}

function home(){
 stopTimer();
 finished=true;
 clear();
 add('h2','仮免合格を目指そう！');
 add('p','全300問からランダムに50問を出題します。合格ラインは45点です。');
 btn('模擬試験を開始（30分）',()=>start('exam'));
 btn('学習モードを開始',()=>start('study'),'secondary');
 add('p','学習モードでは1問ごとに正解と解説を確認できます。');
}

function track(name,params={}){
 try{
  if(typeof gtag==='function'){
   gtag('event',name,{quiz_type:'karimen',mode,...params});
  }
 }catch(e){
  console.warn('Analytics unavailable',e);
 }
}

function start(m){
 mode=m;
 track('quiz_start',{question_count:50});
 begin(shuffle(bank).slice(0,50),false);
}

function begin(items,r){
 stopTimer();
 round=items;
 retry=r;
 answers=Array(items.length).fill(null);
 pos=0;
 feedback=false;
 finished=false;
 deadline=Date.now()+1800000;
 render();
 if(mode==='exam'&&!retry&&!finished){
  ticker=setInterval(tick,250);
  tick();
 }
}

function picture(q,parent,onError){
 if(!q.img)return;
 const im=add('img',undefined,undefined,parent);
 im.alt='問題の図';
 im.onerror=()=>{
  im.replaceWith(el('p','画像を表示できません。画像ファイルを確認してください。','bad'));
  if(onError)onError();
 };
 im.src=q.img;
}

function render(){
 if(finished)return;
 clear();
 app.classList.add('quiz-active');

 const study=retry||mode==='study';
 const q=round[pos];

 const status=add('div',undefined,'status');
 add('span',`${retry?'復習':study?'学習':'模擬試験'}　${pos+1} / ${round.length}`,undefined,status);

 if(!study){
  const t=add('span','','timer',status);
  t.id='timer';
  tick();
  if(finished)return;
 }

 const p=add('progress');
 p.max=round.length;
 p.value=answers.filter(a=>a!==null).length;

 const content=add('div',undefined,'quiz-content');
 content.tabIndex=0;
 content.setAttribute('aria-label','問題文と解説');

 add('p',q.q,'question',content);

 const controls=add('div',undefined,'quiz-controls');
 const row=add('div',undefined,'choices',controls);

 picture(q,content,()=>{
  row.querySelectorAll('button').forEach(b=>b.disabled=true);
 });

 for(const v of [true,false]){
  const b=btn(v?'○':'×',()=>{
   if(finished||feedback)return;
   if(!study&&remaining()===0){
    result(true);
    return;
   }
   answers[pos]=v;

   if(study){
    feedback=true;
    render();
   }else if(pos<round.length-1){
    pos++;
    render();
   }else{
    render();
   }
  },answers[pos]===v?'selected':'',row);

  b.setAttribute('aria-label',v?'正しい':'誤り');
  b.disabled=study&&feedback;
 }

 const nav=add('div',undefined,'nav',controls);

 if(study){
  if(feedback){
   const ok=answers[pos]===q.a;
   const explanation=add('section',undefined,'quiz-feedback',content);
   add('h3',ok?'正解！':'不正解　正解：'+(q.a?'○':'×'),ok?'good':'bad',explanation);
   add('p',q.e,undefined,explanation);
   content.scrollTop=explanation.offsetTop;
  }

  btn(pos===round.length-1?'結果を見る':'次の問題',()=>{
   feedback=false;
   if(++pos===round.length)result();
   else render();
  },'secondary',nav).disabled=!feedback;

 }else{
  btn('前の問題',()=>{
   pos--;
   render();
  },'secondary',nav).disabled=pos===0;

  btn('次の問題',()=>{
   pos++;
   render();
  },'secondary',nav).disabled=pos===round.length-1;
 }

 add('p',`解答済み ${answers.filter(a=>a!==null).length} / ${round.length}問`,'answered-count',controls);

 if(!study){
  btn('試験終了・採点',()=>{
   const n=answers.filter(a=>a===null).length;
   if(confirm(n?`未解答が${n}問あります。採点しますか？`:'採点しますか？')){
    result();
   }
  },undefined,controls);
 }

 btn('中止してメニューへ',()=>{
  if(confirm('今回の解答を破棄しますか？'))home();
 },'secondary',controls);
}

function result(timeout=false){
 if(finished)return;
 finished=true;
 stopTimer();

 const score=round.filter((q,i)=>answers[i]===q.a).length;
 const wrong=round.map((q,i)=>({q,i})).filter(({q,i})=>answers[i]!==q.a);
 const pass=score>=(retry?round.length:45);

 if(!retry&&round.length===50){
  const params={
   score,
   question_count:50,
   answered_count:answers.filter(a=>a!==null).length,
   timed_out:timeout?1:0
  };
  track('quiz_complete',params);
  if(pass)track('quiz_pass',params);
 }

 clear();

 add('h2',retry?(pass?'復習クリア':'再復習しましょう'):(pass?'合格':'不合格'),pass?'good':'bad');

 if(timeout)add('p','制限時間が終了しました。');

 add('p',`${score} / ${round.length} 点`,'score');
 add('p',`未解答：${answers.filter(a=>a===null).length}問`);

 if(wrong.length)add('h3','間違えた問題・未解答の確認');

 for(const {q,i} of wrong){
  const box=add('section',undefined,'review');
  add('h3',`第${i+1}問　正解：${q.a?'○':'×'}`,'good',box);
  add('p',`あなたの解答：${answers[i]===null?'未解答':answers[i]?'○':'×'}`,answers[i]===null?'review-answer review-unanswered':'review-answer bad',box);

  const question=add('p',undefined,'review-text review-question',box);
  add('span','Q','review-label',question);
  add('span',q.q,'review-copy',question);
  picture(q,box);
  const explanation=add('p',undefined,'review-text review-explanation',box);
  add('span','A','review-label',explanation);
  add('span',q.e,'review-copy',explanation);
 }

 if(wrong.length){
  btn(`間違えた${wrong.length}問を再テスト`,()=>begin(shuffle(wrong.map(x=>x.q)),true));
 }

 btn('新しい50問に挑戦',()=>start(mode));
 btn('モード選択に戻る',home,'secondary');
}

load();
