/* ============================================================
   KOALA & CO. — MAIN GAME SCRIPT
   Puzzle content and daily settings are configured in index.html.
   ============================================================ */


/* ============================================================
   1. GENERAL SETTINGS & TEXT LABELS
   Edit button labels and common UI wording here.
   ============================================================ */

const L=CONFIG,$=s=>document.querySelector(s),$$=s=>document.querySelectorAll(s);

const T={
  bridgeSubmit:"Connect the Clues", bridgePlaceholder:"Your Word",
  ladderSubmit:"Add Step", ladderPlaceholder:"Next Word",
  quizRound:"ROUND COMPLETE", bridgeRound:"CONNECTION MADE",
  linkedPrefix:"You linked them with", pointsSuffix:"Points.",
  perfectConnection:"A Perfect Connection!", linksShort:"links short.",
  strongestLink:"Our Strongest Link", nextRound:"Next Round",
  next:"Next", seeResults:"See Results",
  ...((L.texts&&typeof L.texts==="object")?L.texts:{})
};


/* ============================================================
   2. PLAYER PROGRESS & GAME STATE
   Saves progress, scores and current round.
   ============================================================ */

const ld=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch(e){return d}},
sv=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};

let P=ld("ourchain-p",{theme:"device",snd:1}),day,R,N,S,homeScreen=true;

// Versioned progress key for the six-round format.
const KS=d=>"koalaco-v2-s-"+d,lc=()=>new Date().toLocaleDateString("en-CA");

let today=new URLSearchParams(location.search).get("today")||lc();
today=today<L.start?L.start:today>L.end?L.end:today;

const rv=()=>({wrong:0,h:0,steps:[],msg:"",fb:null,qi:0,qw:[]}),
fresh=()=>({ph:"intro",r:0,score:0,pts:[],open:0,...rv()});

const cur=()=>R[S.r],
pot=()=>Math.max(100,1000-L.wrong*S.wrong),
val=()=>($("#in")||{value:""}).value.trim().toLowerCase();


/* ============================================================
   3. WORD UTILITIES
   Word comparison, dictionary validation and path calculations.
   ============================================================ */

const diff1=(x,y)=>x.length==y.length&&[...x].filter((c,i)=>c!=y[i]).length==1;

const wset=r=>new Set([...r.words.split(/\s+/),r.a,r.b]);

function path(a,b,W){
  let q=[[a]],seen=new Set([a]);

  while(q.length){
    let p=q.shift(),l=p.at(-1);
    if(l==b)return p;

    for(const w of W)
      if(!seen.has(w)&&diff1(l,w)){
        seen.add(w);
        q.push([...p,w]);
      }
  }
  return null;
}

const tier=s=>s>=1000?"Perfect!":s>=700?"Great!":s>=400?"Close":s>0?"Warm":"Cold";

const nice=d=>new Date(d+"T12:00").toLocaleDateString("en",{
  month:"long",day:"numeric",year:"numeric"
});

const dictionary=window.WORD_DICTIONARY||new Set();
const extraWords=new Set((L.extraWords||[]).map(w=>String(w).toLowerCase()));
const dictionaryApiCache=new Map();

async function isDictionaryWord(w){
  if(!/^[a-z]+$/.test(w))return false;
  if(dictionary.has(w)||extraWords.has(w))return true;
  if(dictionaryApiCache.has(w))return dictionaryApiCache.get(w);

  // Free public dictionary fallback for words missing from the bundled list.
  try{
    const response=await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(w)}`);
    const valid=response.ok;
    dictionaryApiCache.set(w,valid);
    return valid;
  }catch(e){return false;}
}


/* ============================================================
   4. THEME SETTINGS
   Controls light, dark and device themes.
   ============================================================ */

function theme(){
  document.documentElement.dataset.theme=P.theme=="device"
    ?(matchMedia("(prefers-color-scheme:dark)").matches?"dark":"light")
    :P.theme;
}


/* ============================================================
   5. SOUND EFFECTS & PLAYER FEEDBACK
   Audio is generated locally using Web Audio.
   ============================================================ */

let audioContext=null;

function getAudioContext(){
  const AudioCtx=window.AudioContext||window.webkitAudioContext;
  if(!AudioCtx)return null;

  if(!audioContext)audioContext=new AudioCtx();
  if(audioContext.state==="suspended")audioContext.resume().catch(()=>{});

  return audioContext;
}

const soundPatterns={
  ok:[660,880],
  bad:[220,165],
  hint:[440,554],
  step:[523,659],
  win:[523,659,784,1046],
  hover:[760]
};

function play(n){
  if(!P.snd)return;

  const ctx=getAudioContext();
  if(!ctx)return;

  const notes=soundPatterns[n]||[440],now=ctx.currentTime;

  notes.forEach((hz,i)=>{
    const osc=ctx.createOscillator(),gain=ctx.createGain();

    osc.type=n==="bad"?"triangle":"sine";
    osc.frequency.setValueAtTime(hz,now+i*.085);

    gain.gain.setValueAtTime(.0001,now+i*.085);
    gain.gain.exponentialRampToValueAtTime(
      n==="hover"?.012:n==="win"?.075:.045,
      now+i*.085+.012
    );
    gain.gain.exponentialRampToValueAtTime(
      .0001,
      now+i*.085+(n==="hover"?.075:.17)
    );

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now+i*.085);
    osc.stop(now+i*.085+.19);
  });
}

const buzz=p=>navigator.vibrate&&navigator.vibrate(p);

// Unlock audio after the first player interaction.
document.addEventListener("pointerdown",()=>getAudioContext(),{once:true});

// Hover sound for buttons and controls.
document.addEventListener("pointerover",e=>{
  if(e.pointerType!=="mouse")return;

  const control=e.target.closest("button,.ic,#tabs a,select");

  if(control&&!control.contains(e.relatedTarget))play("hover");
},true);


/* ============================================================
   6. ANIMATIONS & VISUAL EFFECTS
   Confetti, screen shake and other feedback effects.
   ============================================================ */

function confetti(){
  if(matchMedia("(prefers-reduced-motion:reduce)").matches)return;

  const c=$("#cf"),x=c.getContext("2d");
  c.width=innerWidth;
  c.height=innerHeight;

  const ps=[...Array(90)].map(()=>({
    x:innerWidth/2,
    y:innerHeight/2,
    vx:(Math.random()-.5)*16,
    vy:Math.random()*-14-2,
    s:4+Math.random()*6,
    c:["#D995A8","#E8C98A","#83A98E","#EAE5F4"][Math.random()*4|0]
  }));

  let f=0;

  (function t(){
    x.clearRect(0,0,c.width,c.height);

    ps.forEach(p=>{
      p.x+=p.vx;
      p.y+=p.vy;
      p.vy+=.45;
      x.fillStyle=p.c;
      x.fillRect(p.x,p.y,p.s,p.s);
    });

    if(++f<90)requestAnimationFrame(t);
    else x.clearRect(0,0,c.width,c.height);
  })();
}

function shake(){
  const c=$("#app .card");
  if(!c)return;

  c.classList.remove("shake");
  void c.offsetWidth;
  c.classList.add("shake");

  play("bad");
  buzz([40,40,40]);
}


/* ============================================================
   7. PAGE RENDERING & HTML COMPONENTS
   This section controls what the player sees on each screen.
   ============================================================ */

// Creates the letter tiles used in Letter Trail and Jumbled Word.
const row=(w,d)=>`<div class="wr ${d?"dim":""}">${[...w].map(c=>`<b class=lt>${c}</b>`).join("")}</div>`;

// Creates the hidden-letter hint display.
const hs=(w,h)=>(h<1?"":h==1?w[0]+"_".repeat(w.length-1):h==2?w[0]+"_".repeat(w.length-2)+w.at(-1):w).split("").join(" ");

// Gets the secret word for the current round.
const secretWord=()=>String(cur().word||L.secret).toLowerCase();

const sorted=()=>[...secretWord()].sort().join("");

const token=L.mascot||"🐨";


/* ============================================================
   8. LEAF CONNECTION ANIMATION
   Controls the leaf bridge shown on the round feedback screen.
   ============================================================ */

function leafBridge(score){
  const p=Math.max(0,Math.min(1000,Number(score)||0)),perfect=p===1000;

  // Both sides grow towards the centre.
  // A score of 999 still leaves a tiny gap.
  const halfOffset=500-(p/1000*500);

  const leaves=Array.from({length:13},(_,i)=>{
    const x=38+i*27,y=42+Math.sin(i/12*Math.PI)*-13;

    const fromNearestEnd=Math.min(i,12-i)/6;
    const threshold=fromNearestEnd*1000;
    const opacity=p>=threshold?1:.16;
    const rotate=i%2===0?-32:32;

    return `<ellipse class="vine-leaf" cx="${x}" cy="${y}" rx="9" ry="4.5" transform="rotate(${rotate} ${x} ${y})" fill="${i%2===0?'#719875':'#9dbb86'}" style="--leaf-opacity:${opacity};opacity:${opacity}"/>`;
  }).join("");

  return `<div class="leaf-bridge ${perfect?'is-perfect':''}" role="img" aria-label="Leaf chain connection progress: ${p} out of 1000${perfect?'. Perfect Connection!':'. Not fully Connected.'}">
    <svg viewBox="0 0 400 76" aria-hidden="true">
      <path class="vine-track" d="M20 48 Q110 26 200 26" pathLength="500"/>
      <path class="vine-track" d="M380 48 Q290 26 200 26" pathLength="500"/>
      <path class="vine-progress vine-left" d="M20 48 Q110 26 200 26" pathLength="500" style="--vine-offset:${halfOffset};stroke-dashoffset:${halfOffset}"/>
      <path class="vine-progress vine-right" d="M380 48 Q290 26 200 26" pathLength="500" style="--vine-offset:${halfOffset};stroke-dashoffset:${halfOffset}"/>
      ${leaves}
      <circle class="vine-end" cx="20" cy="48" r="5"/>
      <circle class="vine-end" cx="380" cy="48" r="5"/>
    </svg>
    <span class="leaf-score-label ${perfect?'perfect-label':''}">${perfect?'Perfect Connection!':'Connection Growing…'}</span>
    ${perfect?'<span class="leaf-sparkle" aria-hidden="true">✦　✧　✦</span>':''}
  </div>`;
}


/* ============================================================
   9. SHARED UI ELEMENTS
   Progress bar, collected leaves and feedback messages.
   ============================================================ */

const topbar=()=>`<div class=top>
  <div class=bar><i style="width:${S.r/N*100}%"></i></div>
  <div class=row>
    <span>Round ${Math.min(S.r+1,N)}/${N}</span>
    <span class=slots aria-label="${S.pts.length} of ${N} leaves collected">
      ${Array.from({length:N},(_,i)=>`<i class=slot>${i<S.pts.length?"🍃":""}</i>`).join("")}
    </span>
    <span>${S.score} pts</span>
  </div>
</div>`;

const msgs=()=>`<p class=msg>${S.msg}</p>`;

const hintBtn="";


/* ============================================================
   10. SCREEN RENDERING
   Each screen has its own clearly labelled section below.
   ============================================================ */

function render(){
  sv(KS(day),S);
  let h="";
  const r=R[S.r];


  /* ----------------------------------------------------------
     SCREEN 1 — WELCOME / LANDING PAGE
     Edit the welcome heading, date, intro and button here.
     ---------------------------------------------------------- */

  if(homeScreen)
    h=`<div class="card hero welcome-screen">
      <p class="eyebrow">A LITTLE DAILY WORD ADVENTURE</p>
      <div class="welcome-mascots">
        <span>🐨</span><span class="heart-leaf">♥</span><span>🌿</span>
      </div>
      <p class=mu>${nice(day)} · Made for ${L.name}</p>
      <h1>${L.intro}</h1>
      <p class=mu>${N} Rounds · Progress saves on this device</p>
      <button id=go class=btn>${S.ph==="intro"?"Start Our Little Adventure":S.ph==="result"?"View Today’s Keepsake":"Continue Playing"}</button>
    </div>`;


  /* ----------------------------------------------------------
     SCREEN 2 — GAME INTRO
     The screen shown when starting the game.
     ---------------------------------------------------------- */

  else if(S.ph=="intro")
    h=`<div class="card hero">
      <p class=mu>${nice(day)} · For ${L.name}</p>
      <h1>${L.intro}</h1>
      <p class=mu>${N} Rounds · saves on this device</p>
      <button id=go class=btn>Start</button>
    </div>`;


  /* ----------------------------------------------------------
     SCREEN 3 — CHAPTER TITLE CARD
     Displays chapter transitions between selected rounds.
     ---------------------------------------------------------- */

  else if(S.ph=="chapter")
    h=topbar()+`<div class="card hero">
      <p class=mu>A little chapter</p>
      <h1>${L.chapters[S.r]}</h1>
      <button id=nx2 class=btn>Let's go</button>
    </div>`;


  /* ----------------------------------------------------------
     SCREEN 4 — ROUND PLAY PAGES
     The round type determines which game screen is displayed.
     ---------------------------------------------------------- */

  else if(S.ph=="play"){

    /* --------------------------------------------------------
       ROUND PAGE A — TWO-WORD BRIDGE / CLOSEST WORD

       Used for:
       - Connecting two clue words.
       - Finding a word closest in meaning to one clue.

       Edit the visible heading and instructions in this block.
       -------------------------------------------------------- */

    if(r.t=="bridge"){
      const b=Object.keys(r.a)[0];

      h=topbar()+`<div class="card bridge-card">
        <p class=eyebrow>TWO-WORD BRIDGE</p>
        <p class=bridge-instruction>${r.prompt|| (r.c.length==1?"Find a word closest in meaning":"Find one word that connects these clues")}</p>
        <div class="bridge-board">
          <div class="bridge-endpoint">${r.c[0]}</div>
          <div class="chain-connector idle-chain" aria-hidden="true">
            <span class="idle-leaves">🍃 ❧ 🍃</span>
            <span class="chain-mid">${token}</span>
            <span class="idle-leaves">🍃 ❧ 🍃</span>
          </div>
          <div class="bridge-endpoint">${r.c[1]||"?"}</div>
        </div>
        <p class=hint>${hs(b,S.h)}</p>
        <input id=in autocomplete=off autocapitalize=off spellcheck=false placeholder="${T.bridgePlaceholder}">
        <button id=sb class=btn>${T.bridgeSubmit}</button>
        ${msgs()}
      </div>`;
    }


    /* --------------------------------------------------------
       ROUND PAGE B — LETTER TRAIL

       The player changes one letter at a time to reach the
       target word. Every step must be a valid word.
       -------------------------------------------------------- */

    else if(r.t=="ladder")
      h=topbar()+`<div class=card>
        <p class=mu>${r.prompt||"Change one letter at a time. Every step must be a real word."}</p>
        ${[r.a,...S.steps].map(w=>row(w)).join("")}
        <p class=mu style="margin:2px">⋮</p>
        ${row(r.b,1)}
        <input id=in autocomplete=off autocapitalize=off maxlength=${r.a.length} spellcheck=false placeholder="${T.ladderPlaceholder}">
        <button id=ad class=btn>${T.ladderSubmit}</button>
        <p class=msg>${S.msg}</p>
      </div>`;


    /* --------------------------------------------------------
       ROUND PAGE C — PERSONAL QUIZ

       Multiple-choice questions.
       Edit the actual questions and answers in index.html
       under CONFIG.days or the relevant quiz configuration.
       -------------------------------------------------------- */

    else if(r.t=="quiz"){
      const q=r.qs[S.qi];

      h=topbar()+`<div class=card>
        <p class=mu>${r.prompt||`A little question · ${S.qi+1}/${r.qs.length}`}</p>
        <h2>${q.q}</h2>
        ${q.o.map((o,i)=>`<button id=q${i} class="opt ${S.qw.includes(i)?"no":""}" ${S.qw.includes(i)?"disabled":""}>${o}</button>`).join("")}
      </div>`;
    }


    /* --------------------------------------------------------
       ROUND PAGE D — JUMBLED WORD / SECRET WORD SCRAMBLE

       Displays the scrambled letters and lets the player
       enter the hidden secret word.
       -------------------------------------------------------- */

    else
      h=topbar()+`<div class=card>
        <p class=mu>${r.prompt||`Finale · Your ${token} tokens have turned into letters. Unscramble the secret word.`}</p>
        <div class=wr>${[...sorted()].map(c=>`<b class=lt>${c}</b>`).join("")}</div>
        <p class=hint>${S.h?L.secret.slice(0,S.h).split("").join(" "):""}</p>
        <input id=in autocomplete=off autocapitalize=off placeholder="the secret word">
        <button id=sc class=btn>Unlock</button>
        ${msgs()}
      </div>`;
  }


  /* ----------------------------------------------------------
     SCREEN 5 — ROUND FEEDBACK / SCORE PAGE

     Displays:
     - Leaf connection animation.
     - Score counter.
     - Perfect connection message.
     - Floating hearts.
     - Next round button.

     Visual styling and animation timings are in style.css.
     ---------------------------------------------------------- */

  else if(S.ph=="fb"){
    const f=S.fb, bridge=f.kind==="bridge";

    const best=f.bestWord||Object.keys(cur().a||{}).sort((a,b)=>(cur().a[b]||0)-(cur().a[a]||0))[0]||"";

    const linksShort=Math.max(0,Math.ceil((1000-f.p)/55));

    h=topbar()+`<div class="card feedback-card ${bridge?"bridge-feedback":""}">
      <div class="retro-hearts" aria-hidden="true">
        <span>♥</span><span>♡</span><span>♥</span><span>♡</span>
        <span>♥</span><span>♡</span><span>♥</span><span>♡</span>
      </div>

      ${leafBridge(f.p)}

      <p class="eyebrow">${bridge?T.bridgeRound:T.quizRound}</p>

      ${bridge?`<h2 class="linked-line">${T.linkedPrefix} <strong>${f.word}</strong>.</h2>`:`<h1>${f.t}</h1>`}

      <p class="score-line">
        <strong class="count-up" data-count="${f.p}">0</strong>
        <span>${T.pointsSuffix}</span>
        ${bridge?`<span class="links-short">${linksShort===0?T.perfectConnection:`${linksShort} ${T.linksShort}`}</span>`:""}
      </p>

      <div class="score-meter"><i style="--meter:${f.p/10}%"></i></div>

      <p class="rank-line">Leaf Connection · ${f.p}/1,000</p>
      <p class="strongest-line">${f.x|| (bridge?`${T.strongestLink}: ${best}`:"")}</p>

      <button id=nx class=btn>${S.r+1>=N?T.seeResults:T.nextRound}</button>
      <p class="tiny-note">Every little link brings us closer.</p>
    </div>`;
  }


  /* ----------------------------------------------------------
     SCREEN 6 — DAILY RESULTS / KOALA KEEPSAKE

     Displays the final score, collected leaves and the
     personal Koala Keepsake message.
     ---------------------------------------------------------- */

  else{
    const pc=S.score/(N*1000),st=pc>.8?3:pc>.55?2:1;
    const keepsake=(L.keepsakes&&L.keepsakes[day])||L.final;

    h=topbar()+`<div class="card keepsake-card">
      <div class="keepsake-celebration" aria-hidden="true">
        <span>♥</span><span>♡</span><span>✦</span><span>🌸</span>
        <span>♥</span><span>🍃</span><span>♡</span><span>✧</span>
        <span>🌷</span><span>♥</span><span>✦</span><span>♡</span>
      </div>
      <p class=mu>All Six Leaves Collected, ${L.name}!</p>
      <p class=big>${S.score}</p>

      <div class="keepsake-leaves" aria-label="Six Collected Leaves">
        <span>🍃</span><span>🍃</span><span>🍃</span>
        <span>🍃</span><span>🍃</span><span>🍃</span>
      </div>

      <div class="final-mascot-score">
        <span>🐨</span><span class="heart-leaf">♥</span><span>🌿</span>
      </div>

      <p class=eyebrow>YOUR KOALA KEEPSAKE</p>
      <h1>${["Getting there","Word Wizard","Soulmate Level"][st-1]}</h1>
      <div class=msgbox>${keepsake}</div>

      <button id=shr class=btn style="background:var(--tile);color:var(--tx)">Share Result</button>
      <div class=row2><button id=arc class=ghost>Archive</button></div>
    </div>`;
  }


  /* ----------------------------------------------------------
     RENDER THE SELECTED SCREEN
     Adds the generated HTML to the page and runs score animation.
     ---------------------------------------------------------- */

  if(day==="2026-12-27") h=`<div class="birthday-banner" aria-label="A little birthday celebration"><span>🌷</span><span>🕯️</span><span class="birthday-cake">🎂</span><strong>A little birthday magic</strong><span>🌸</span><span>🕯️</span><span>🌼</span></div><div class="birthday-float" aria-hidden="true"><span>🌸</span><span>✿</span><span>🕯️</span><span>🌷</span><span>♥</span><span>🌼</span><span>✧</span><span>🕯️</span><span>🌸</span><span>✿</span></div>`+h;

  $("#app").innerHTML=h;

  const counter=$("#app .count-up");

  if(counter){
    const target=Number(counter.dataset.count)||0,
          duration=3000,
          start=performance.now();

    const tick=now=>{
      const t=Math.min(1,(now-start)/duration);
      const eased=1-Math.pow(1-t,3);

      counter.textContent=Math.round(target*eased).toLocaleString();

      if(t<1)requestAnimationFrame(tick);
    };

    requestAnimationFrame(tick);
  }

  const i=$("#in");
  if(i&&innerWidth>600)i.focus();
}


/* ============================================================
   11. GAMEPLAY LOGIC
   Change how each round works in this section.
   ============================================================ */

function msg(t,s){
  S.msg=t;
  render();
  if(s)shake();
}


/* ------------------------------------------------------------
   SHARED ROUND FINISH
   Used by Bridge, Letter Trail, Quiz and Jumbled Word.
   ------------------------------------------------------------ */

function finish(p,x,meta={}){
  p=Math.max(0,Math.min(1000,Math.floor(p)));

  S.score+=p;
  S.pts.push(p);
  S.ph="fb";
  S.fb={p,x,t:p>=900?"Lovely!":p>=600?"Great Job!":"Nice One!",...meta};

  play(p>=700?"win":"ok");

  if(p>=700){
    confetti();
    buzz(60);
  }

  render();
}


/* ------------------------------------------------------------
   LOGIC A — TWO-WORD BRIDGE / CLOSEST WORD
   Checks the entered word and calculates its connection score.
   ------------------------------------------------------------ */

async function bridge(){
  const r=cur(),w=val();
  if(!w)return;

  if(r.c.map(x=>x.toLowerCase()).includes(w))
    return msg("That's one of the clues. Try a connecting word!",1);

  const submit=$("#sb");

  if(submit){
    submit.disabled=true;
    submit.textContent="Checking Word…";
  }

  const valid=await isDictionaryWord(w);

  if(!valid){
    if(submit){
      submit.disabled=false;
      submit.textContent=T.bridgeSubmit;
    }

    return msg("That word wasn't found in the dictionary. Check the spelling or try another word.",1);
  }

  let known=(r.a&&r.a[w]!==undefined)?r.a[w]:(r.related&&r.related[w]!==undefined)?r.related[w]:null;

  let score=known,feedback="";

  if(known===null){
    try{
      if(!window.KoalaSemantic)
        throw new Error("Semantic Engine Unavailable");

      score=await window.KoalaSemantic.scoreWord(w,r.c);

      feedback=`AI Connection Score · Compared with ${r.c.join(" and ")}.`;
    }catch(e){
      if(submit){
        submit.disabled=false;
        submit.textContent=T.bridgeSubmit;
      }

      return msg("The free word-scoring model is still loading or couldn't connect. Please try again in a moment.",1);
    }
  }else{
    feedback=`${tier(known)} · Curated Puzzle Score.`;
  }

  const finalScore=Math.min(Math.round(score),pot());

  const bestWord=Object.keys(r.a||{}).sort((a,b)=>(r.a[b]||0)-(r.a[a]||0))[0]||w;

  finish(finalScore,feedback,{kind:"bridge",word:w,bestWord});
}


/* ------------------------------------------------------------
   LOGIC B — LETTER TRAIL
   Validates each one-letter change and calculates path score.
   ------------------------------------------------------------ */

function ladder(){
  const r=cur(),w=val(),W=wset(r),prev=[r.a,...S.steps].at(-1);

  if(!W.has(w)||!diff1(prev,w))
    return msg("Change exactly one letter and use a word in this ladder's word list.",1);

  S.steps.push(w);
  play("step");
  S.msg="";

  if(w==r.b){
    const p=path(r.a,r.b,W),par=p? p.length-1:S.steps.length;

    return finish(
      Math.max(100,1000-100*Math.max(0,S.steps.length-par)),
      `${S.steps.length} steps (best is ${par})`
    );
  }

  render();
}


/* ------------------------------------------------------------
   LOGIC C — PERSONAL QUIZ
   Checks the selected multiple-choice answer.
   ------------------------------------------------------------ */

function quiz(i){
  const r=cur(),q=r.qs[S.qi];

  // A quiz question is one-and-done: reveal the answer and finish the round.
  if(i===q.a){
    play("step");

    return finish(1000,`Correct! The answer is “${q.o[q.a]}”.`,{kind:"quiz"});
  }

  S.wrong++;
  play("bad");

  return finish(pot(),`Not Quite — The correct answer is “${q.o[q.a]}”.`,{kind:"quiz"});
}


/* ------------------------------------------------------------
   LOGIC D — JUMBLED WORD / SECRET WORD SCRAMBLE
   Checks whether the player entered the secret word correctly.
   ------------------------------------------------------------ */

function scr(){
  if(val()==secretWord())
    return finish(pot(),`The secret word was “${secretWord()}”`);

  if(val()){
    S.wrong++;
    msg("Not Quite, Keep Going",1);
  }
}


/* ------------------------------------------------------------
   MOVE TO THE NEXT ROUND
   Resets round-specific progress and shows the next screen.
   ------------------------------------------------------------ */

function next(){
  S.r++;
  Object.assign(S,rv());

  S.ph=S.r>=N?"result":"play";

  if(S.ph=="result"){
    confetti();
    play("win");
  }

  render();
}


/* ============================================================
   12. SHARE RESULT
   Creates the shareable score image.
   ============================================================ */

async function share(){
  const pc=S.score/(N*1000),st=pc>.8?3:pc>.55?2:1,
        c=document.createElement("canvas");

  c.width=600;
  c.height=800;

  const x=c.getContext("2d"),
        g=x.createLinearGradient(0,0,0,800);

  g.addColorStop(0,"#FFF9F2");
  g.addColorStop(1,"#EAE5F4");

  x.fillStyle=g;
  x.fillRect(0,0,600,800);

  x.fillStyle="#45404A";
  x.textAlign="center";
  x.font="700 52px Georgia,serif";
  x.fillText(L.gameName||"Koala & Co.",300,130);

  x.font="54px sans-serif";
  x.fillText(L.mascot||"🐨",300,205);

  x.font="26px sans-serif";
  x.fillText(nice(day),300,260);

  x.font="800 110px sans-serif";
  x.fillText(S.score,300,410);

  x.font="32px sans-serif";
  x.fillText("points",300,455);

  x.fillStyle="#83A98E";
  x.font="70px sans-serif";
  x.fillText("🐨  ♥  🌿",300,570);

  S.pts.forEach((p,i)=>{
    x.fillStyle=p>=700?"#83A98E":p>=300?"#E8C98A":"#D9827D";
    x.beginPath();
    x.arc(300-(N-1)*34+i*68,680,22,0,7);
    x.fill();
  });

  const b=await new Promise(r=>c.toBlob(r));
  if(!b)return;

  const f=new File([b],"koala-and-co.png",{type:"image/png"});

  if(navigator.canShare&&navigator.canShare({files:[f]}))
    navigator.share({files:[f]}).catch(()=>{});
  else{
    const a=document.createElement("a");
    a.href=URL.createObjectURL(b);
    a.download="koala-and-co.png";
    a.click();
  }
}


/* ============================================================
   13. BUTTON ACTIONS & EVENT LISTENERS
   Connects buttons to their respective game functions.
   ============================================================ */

const act={
  go(){
    homeScreen=false;
    if(S.ph==="intro")S.ph="play";
    render();
  },

  nx2(){
    S.ph="play";
    render();
  },

  sb:bridge,
  ad:ladder,
  sc:scr,
  nx:next,

  op(){
    S.open=1;
    confetti();
    play("win");
    render();
  },

  shr:share,
  arc(){location.hash="#archive"}
};

// Handles button clicks inside the game.
$("#app").addEventListener("click",e=>{
  const b=e.target.closest("button");
  if(!b)return;

  const i=b.id;

  if(/^q\d+$/.test(i))
    return quiz(+i.slice(1));

  act[i]&&act[i]();
});

// Allows players to submit words by pressing Enter.
$("#app").addEventListener("keydown",e=>{
  if(e.key=="Enter"&&e.target.id=="in"){
    const t=cur().t;
    (t=="bridge"?bridge:t=="ladder"?ladder:scr)();
  }
});


/* ============================================================
   14. ARCHIVE & DATE NAVIGATION
   Creates the daily calendar and loads selected dates.
   ============================================================ */

function openDay(d){
  day=d;
  R=L.days[d]||L.sets[(+d.slice(8)-1)%L.sets.length];
  N=R.length;

  S=ld(KS(d),null)||fresh();

  render();
}

function arch(){
  const[Y,M]=L.start.split("-").map(Number),
        dim=new Date(Y,M,0).getDate();

  let cells="",done=0;

  for(let d=1;d<=dim;d++){
    const dt=`${Y}-${String(M).padStart(2,"0")}-${String(d).padStart(2,"0")}`,
          s=ld(KS(dt),null);

    const lock=dt>today||dt<L.start||dt>L.end,
          fin=s&&s.ph=="result";

    if(fin)done++;

    cells+=`<button class="day ${lock?"lock":fin?"done":s&&s.pts.length?"part":dt==today?"current":""}" data-d=${dt} ${lock?"disabled":""}>${d}<small>${fin?s.score:lock?"🔒":dt==today?"TODAY":""}</small></button>`;
  }

  $("#archive").innerHTML=`<h1>December ${Y}</h1><p class=mu>${done} Completed · Choose a day to play.</p><div class=cal>${"SMTWTFS".split("").map(c=>`<span>${c}</span>`).join("")}${'<i></i>'.repeat(new Date(Y,M-1,1).getDay())}${cells}</div>`;
}

// Loads the selected day from the archive.
$("#archive").addEventListener("click",e=>{
  const b=e.target.closest("[data-d]");

  if(b){
    openDay(b.dataset.d);
    location.hash="#play";
  }
});


/* ============================================================
   15. PAGE NAVIGATION
   Controls the Play, How to Play, Archive and other pages.
   ============================================================ */

function route(){
  const h=(location.hash.slice(1)||"play");

  $$(".page").forEach(p=>p.hidden=p.id!=h);
  $$("#tabs a").forEach(a=>a.classList.toggle("on",a.hash=="#"+h));

  if(h=="archive")arch();

  scrollTo(0,0);
}

addEventListener("hashchange",route);


/* ============================================================
   16. THEME, SOUND & HEADER CONTROLS
   Controls the theme selector, sound button and logo.
   ============================================================ */

matchMedia("(prefers-color-scheme:dark)").addEventListener("change",theme);

$("#th").value=P.theme;

$("#th").onchange=e=>{
  P.theme=e.target.value;
  sv("ourchain-p",P);
  theme();
};

$("#sn").textContent=P.snd?"🔊":"🔇";

$("#sn").onclick=()=>{
  P.snd=P.snd?0:1;
  sv("ourchain-p",P);
  $("#sn").textContent=P.snd?"🔊":"🔇";
};

// Clicking the logo returns to the welcome screen.
const logo=$(".logo");

if(logo)
  logo.addEventListener("click",e=>{
    e.preventDefault();
    homeScreen=true;
    location.hash="#play";
    render();
  });


/* ============================================================
   17. INITIALISE THE GAME
   Sets the page title, theme and today's puzzle.
   ============================================================ */

document.title=`${L.gameName||"Koala & Co."} · Ki-27`;

const brand=$("#brandName");

if(brand)
  brand.textContent=L.gameName||"Koala & Co.";

theme();
openDay(today);
route();

const footerCopy=$("#footerCopy");

if(footerCopy&&L.footerText)
  footerCopy.textContent=L.footerText;