
/* ---------------------------------------------------------------- screen sweep */
(function(){
  var s=document.createElement('div');
  s.className='screen-sweep'; s.setAttribute('aria-hidden','true');
  document.body.appendChild(s);
  setTimeout(function(){ s.remove(); }, 1200);
})();

/* ---------------------------------------------------------------- reading position + progress */
(function(){
  var prose=document.querySelector('.prose');
  if(!prose) return;
  var book=document.body.getAttribute('data-book')||'book';
  var ch=(document.querySelector('.bm-btn')||{}).dataset && document.querySelector('.bm-btn').dataset.ch;
  if(!ch) return;

  var bar=document.createElement('div');
  bar.className='progbar'; document.body.appendChild(bar);

  var KEY='th-pos-'+book;
  var store={};
  try{ store=JSON.parse(localStorage.getItem(KEY)||'{}'); }catch(e){}

  var lastSave=0;
  // `total` is a property of the document, not of the scroll position, so measure
  // it once per frame at most instead of per scroll event. Reading it inside the
  // handler meant a getBoundingClientRect() on a 13,000px element on every scroll
  // event, which forces layout: measured 245 style recalcs and 85 layouts across
  // 80 frames of scrolling, and the page ran at 34-42ms/frame on a throttled CPU.
  var total=-1;
  function measure(){
    var r=prose.getBoundingClientRect();
    total=r.height-window.innerHeight;
    return -r.top;
  }

  // `save` must not touch layout. It receives the values the scroll handler has
  // already measured, and only writes when the position actually changed and the
  // 600ms gate has elapsed - localStorage.setItem is synchronous and serialising
  // the whole store on every scroll event was costing more than the paint.
  function save(top, height){
    var now=Date.now();
    var pct=height>0?Math.min(1,Math.max(0,top/height)):0;
    var last=store[ch];
    if(last && Math.abs((last.p||0)-window.scrollY)<40 && Math.abs((last.t||0)-Math.round(pct*100))<1) return;
    if(now-lastSave<600) return;
    lastSave=now;
    // Opening a chapter and leaving without reading must not erase progress.
    // The in-memory `store` was parsed at page load, so read the live value:
    // a beforeunload at scrollY 0 must never downgrade 42% to 0%.
    var live={};
    try{ live=JSON.parse(localStorage.getItem(KEY)||'{}'); }catch(e){}
    var prior=live[ch]||store[ch];
    if(pct<=0 && window.scrollY<50 && prior && prior.t>0) return;
    // nothing to record at the very top of an unread chapter
    if(pct<=0 && window.scrollY<50 && !prior) return;
    store[ch]={p:window.scrollY, t:Math.round(pct*100), at:now};
    try{ localStorage.setItem(KEY,JSON.stringify(store)); }catch(e){}
  }

  // One update per animation frame, not one per scroll event. Scroll fires far
  // faster than the screen refreshes, so the old handler repeated identical work
  // dozens of times per frame.
  var ticking=false;
  function onScroll(){
    if(ticking) return;
    ticking=true;
    requestAnimationFrame(function(){
      ticking=false;
      var top=measure();
      var pct=total>0?Math.min(1,Math.max(0,top/total)):0;
      bar.style.transform='scaleX('+pct+')';
      save(top, total);
    });
  }
  window.addEventListener('scroll',onScroll,{passive:true});
  window.addEventListener('resize',function(){ total=-1; },{passive:true});
  window.addEventListener('beforeunload',function(){
    var liveTotal=total;
    if(liveTotal<0){ var r=prose.getBoundingClientRect(); liveTotal=r.height-window.innerHeight; }
    save(-(prose.getBoundingClientRect().top), liveTotal);
  });

  // resume toast — only if we have a meaningful saved position
  var prev=store[ch];
  if(prev && prev.p>400){
    var t=document.createElement('div');
    t.className='toast';
    t.innerHTML='Resume where you left off? <a href="#" id="resumeGo">Jump to '+prev.t+'%</a>';
    document.body.appendChild(t);
    requestAnimationFrame(function(){ t.classList.add('on'); });
    var close=function(){ t.classList.remove('on'); setTimeout(function(){t.remove();},300); };
    t.querySelector('#resumeGo').addEventListener('click',function(e){
      e.preventDefault(); window.scrollTo({top:prev.p,behavior:'smooth'}); close();
    });
    setTimeout(close, 9000);
  }
})();

/* ---------------------------------------------------------------- continue reading
   Scoped to the book whose hub is open: the card only reports a position inside
   that novel, so the master library page never interrupts a reader with it. */
(function(){
  var el=document.getElementById('continueCard');
  if(!el) return;
  var book=el.getAttribute('data-book')||'';
  if(!book) return;
  var st={};
  try{ st=JSON.parse(localStorage.getItem('th-pos-'+book)||'{}'); }catch(e){}
  var best=null;
  Object.keys(st).forEach(function(ch){
    var v=st[ch];
    if(v && typeof v.at==='number' && (!best || v.at>best.at)) best={ch:+ch,t:v.t,p:v.p,at:v.at};
  });
  if(!best) return;
  var title=el.getAttribute('data-title')||book;
  el.innerHTML='<div class="sub">Pick up where you stopped</div>'+
    '<h3>Chapter '+best.ch+'</h3>'+
    '<p>You were '+best.t+'% through. Straight back to the page.</p>'+
    '<div class="meta"><span>Resume &rarr;</span></div>';
  el.href='c'+best.ch+'.html';
  el.style.display='';
  if(el.parentElement && el.parentElement.classList.contains('books')){
    el.parentElement.style.display='';
  }
})();

/* ---------------------------------------------------------------- keyboard reading nav */
(function(){
  var prev=document.querySelector('.chend-prev[rel="prev"]')||document.querySelector('.pager a:not(.r)');
  var next=document.querySelector('.chend-next[rel="next"]')||document.querySelector('.pager a.r');
  var bm=document.querySelector('.bm-btn');
  var tocBtn=document.querySelector('[data-toc-toggle]');
  if(!prev && !next && !bm && !tocBtn) return;
  document.addEventListener('keydown',function(e){
    var tag=(e.target.tagName||'').toLowerCase();
    if(tag==='input'||tag==='textarea'||e.target.isContentEditable||e.metaKey||e.ctrlKey||e.altKey) return;
    if(e.key==='j'||e.key==='ArrowRight'){ if(next) next.click(); }
    if(e.key==='k'||e.key==='ArrowLeft'){ if(prev) prev.click(); }
    if(e.key==='b'&&bm){ bm.click(); }
    if(e.key==='c'&&tocBtn){ tocBtn.click(); }
  });
})();

/* ---------------------------------------------------------------- contents + bookmarks */
(function(){
  var toc=document.getElementById('toc');
  var toggle=document.querySelector('[data-toc-toggle]');
  var close=document.getElementById('tocClose');
  var list=document.getElementById('tocList');

  function openToc(on){
    if(!toc) return;
    toc.classList.toggle('open',on);
    document.body.classList.toggle('toc-open',on);
    if(toggle) toggle.setAttribute('aria-expanded', on?'true':'false');
    lockPage(on);
    // deliberately NOT persisted: a restored-open panel on a new page would
    // lock the chapter with no obvious cause (the ATTH "cannot scroll" bug)
  }

  // Deliberately NO page-scroll locking. Anything that sets overflow:hidden on
  // html/body can leave a chapter unscrollable, and the CSS already contains
  // panel scroll to .toc via overscroll-behavior.
  function lockPage(on){ /* intentionally empty */ }
  if(toggle) toggle.addEventListener('click',function(e){
    e.preventDefault(); openToc(!toc.classList.contains('open'));
  });
  if(close) close.addEventListener('click',function(){ openToc(false); });

  // Escape closes it too, so the page can never be left locked.
  document.addEventListener('keydown',function(e){
    if(e.key==='Escape' && toc && toc.classList.contains('open')) openToc(false);
  });
  // Always start closed: a persisted-open panel would lock the page on load.
  try{ localStorage.removeItem('th-toc-open'); }catch(e){}
  document.documentElement.classList.remove('page-locked');
  window.addEventListener('pageshow', function(){
    if(!toc || !toc.classList.contains('open'))
      document.documentElement.classList.remove('page-locked');
  });

  // scroll the current chapter into view INSIDE the list only (never the page)
  var curRow=list && list.querySelector('.toc-row.cur');
  if(curRow){
    var rowTop=curRow.offsetTop, rowH=curRow.offsetHeight;
    var viewH=list.clientHeight;
    if(rowTop < list.scrollTop || rowTop + rowH > list.scrollTop + viewH){
      list.scrollTop = Math.max(0, rowTop - viewH/2 + rowH/2);
    }
  }

  // Close the panel when following a link, so the next page is not left with a stuck drawer
  if(list) list.addEventListener('click', function(e){
    if(e.target.closest('.toc-row')) openToc(false);
  });

  // Wheel over the panel must never scroll the chapter behind it.
  // Scoped tightly: only when the panel is actually open and visible.
  if(toc) toc.addEventListener('wheel', function(e){
    if(!toc.classList.contains('open')) return;          // closed -> never intercept
    if(list && list.contains(e.target)) return;          // list handles its own scroll
    var r = toc.getBoundingClientRect();
    if (r.width < 10 || r.right < 0) return;             // panel off-screen -> never intercept
    e.preventDefault();
  }, {passive:false});

  // Touch equivalent for phones.
  if(toc){
    var ty=0;
    toc.addEventListener('touchstart', function(e){ ty=e.touches[0].clientY; }, {passive:true});
    toc.addEventListener('touchmove', function(e){
      if(list && list.contains(e.target)) return;
      e.preventDefault();
    }, {passive:false});
  }

  /* ---------------- bookmarks (localStorage, per book) */
  if(!list) return;
  var book=(document.body.getAttribute('data-book')||'book');
  var KEY='th-bm-'+book;
  function load(){ try{ return JSON.parse(localStorage.getItem(KEY)||'[]'); }catch(e){ return []; } }
  function save(a){ try{ localStorage.setItem(KEY,JSON.stringify(a)); }catch(e){} }

  function paint(){
    var bm=load();
    [].forEach.call(list.querySelectorAll('.toc-row'),function(r){
      r.classList.toggle('bm', bm.indexOf(+r.dataset.ch)>-1);
    });
    var c=document.getElementById('bmCount');
    if(c) c.textContent = bm.length ? '('+bm.length+')' : '';
    var btn=document.querySelector('.bm-btn');
    if(btn){
      var n=+btn.dataset.ch, on=bm.indexOf(n)>-1;
      btn.classList.toggle('on',on);
      btn.querySelector('.star').textContent = on ? '\u2605' : '\u2606';
      btn.querySelector('.lbl').textContent = on ? 'Bookmarked' : 'Bookmark';
    }
    applyFilter();
  }

  function applyFilter(){
    var f=activeFilter;
    var bm=load();
    var shown=0;
    [].forEach.call(list.querySelectorAll('.toc-row'),function(r){
      var keep = f==='all' || bm.indexOf(+r.dataset.ch)>-1;
      r.hidden=!keep; if(keep) shown++;
      // in bookmark mode each row gets its own remove control
      var x=r.querySelector('.toc-bx');
      if(f==='bm' && keep){
        if(!x){
          x=document.createElement('button');
          x.className='toc-bx'; x.type='button';
          x.title='Remove bookmark'; x.setAttribute('aria-label','Remove bookmark');
          x.innerHTML='&times;';
          x.addEventListener('click',function(ev){
            ev.preventDefault(); ev.stopPropagation();
            var n=+r.dataset.ch, a=load(), i=a.indexOf(n);
            if(i>-1) a.splice(i,1);
            save(a); paint();
          });
          r.appendChild(x);
        }
        r.classList.add('bm-mode');
      } else if(x){
        x.remove();
        r.classList.remove('bm-mode');
      }
    });
    // the list is grid:30px 1fr auto; a 4th child needs a column
    list.classList.toggle('bm-mode', f==='bm');
    list.classList.toggle('empty', shown===0);
    var em=document.getElementById('tocEmpty');
    if(em){
      em.innerHTML = (f==='bm')
        ? 'No bookmarks yet. Tap &#9734; on a chapter to save it here.'
        : 'Nothing to show.';
    }
  }

  var activeFilter='all';
  [].forEach.call(document.querySelectorAll('.toc-tab'),function(t){
    t.addEventListener('click',function(){
      [].forEach.call(document.querySelectorAll('.toc-tab'),function(x){x.classList.remove('on');});
      t.classList.add('on'); activeFilter=t.dataset.filter; applyFilter();
    });
  });

  var bbtn=document.querySelector('.bm-btn');
  if(bbtn) bbtn.addEventListener('click',function(){
    var n=+bbtn.dataset.ch, bm=load(), i=bm.indexOf(n);
    if(i>-1) bm.splice(i,1); else bm.push(n);
    bm.sort(function(a,b){return a-b;});
    save(bm); paint();
  });

  paint();
})();

/* ---------------------------------------------------------------- rail expand */
(function(){
  var r=document.getElementById('rail');
  if(!r) return;
  var t=document.getElementById('railToggle');
  var narrow=function(){ return window.matchMedia('(max-width:900px)').matches; };

  // On wide screens the rail pushes the page; on narrow it overlays as a drawer.
  r.addEventListener('mouseenter',function(){
    if(!narrow()) document.body.classList.add('rail-open');
  });
  r.addEventListener('mouseleave',function(){
    if(!narrow()) document.body.classList.remove('rail-open');
  });

  if(t){
    t.addEventListener('click',function(e){
      e.stopPropagation();
      // the class on the rail widens it; body.rail-open is what shifts the page
      var on=r.classList.toggle('open');
      document.body.classList.toggle('rail-open', on);
      t.setAttribute('aria-expanded', on?'true':'false');
    });
    document.addEventListener('click',function(e){
      if(narrow() && !r.contains(e.target) && e.target!==t){
        r.classList.remove('open');
        document.body.classList.remove('rail-open');
        t.setAttribute('aria-expanded', 'false');
      }
    });
  }
})();

/* ---------------------------------------------------------------- lightbox */
(function(){
  var lb=document.querySelector('.lightbox');
  if(!lb) return;
  var lbImg=lb.querySelector('img');
  var lbCap=lb.querySelector('.lb-text');
  var lbNum=lb.querySelector('.lb-num');
  var prevBtn=lb.querySelector('.lb-prev');
  var nextBtn=lb.querySelector('.lb-next');
  var items=[], cur=0;

  function visibleImgs(){
    return [].filter.call(
      document.querySelectorAll('figure.art img, .embed, .mapbox img'),
      function(img){ var fig=img.closest('figure.art'); return !fig || !fig.hidden; }
    );
  }
  function showAt(i){
    if(!items.length) return;
    cur=(i+items.length)%items.length;
    var el=items[cur];
    if(lbImg) lbImg.src=el.src;
    var fig=el.closest('figure.art');
    var cap=(fig && fig.querySelector('figcaption')) ? fig.querySelector('figcaption').textContent : (el.alt||'');
    if(lbCap) lbCap.textContent=cap;
    if(lbNum) lbNum.textContent=(items.length>1)?((cur+1)+' / '+items.length):'';
    if(prevBtn) prevBtn.hidden=items.length<2;
    if(nextBtn) nextBtn.hidden=items.length<2;
  }

  document.addEventListener('click',function(e){
    var t=e.target;
    if(t.closest('.lb-prev')){ e.stopPropagation(); showAt(cur-1); return; }
    if(t.closest('.lb-next')){ e.stopPropagation(); showAt(cur+1); return; }
    if(t.closest('.lb-close') || t===lb || (lb.contains(t) && t.tagName!=='IMG' && !t.closest('.lb-nav'))){ lb.classList.remove('on'); return; }
    if(t.tagName==='IMG'&&(t.closest('figure.art')||t.classList.contains('embed')||t.closest('.mapbox'))){
      items=visibleImgs();
      var idx=items.indexOf(t);
      showAt(idx<0?0:idx);
      lb.classList.add('on');
      e.preventDefault();
    }
  });
  document.addEventListener('keydown',function(e){
    if(!lb.classList.contains('on')) return;
    if(e.key==='Escape') lb.classList.remove('on');
    else if(e.key==='ArrowLeft' && items.length>1) showAt(cur-1);
    else if(e.key==='ArrowRight' && items.length>1) showAt(cur+1);
  });
})();

/* ---------------------------------------------------------------- book hub chapter badges */
(function(){
  var wrap=document.querySelector('.chaps[data-book]');
  if(!wrap) return;
  var book=wrap.getAttribute('data-book');
  var pos={}, bm=[];
  try{ pos=JSON.parse(localStorage.getItem('th-pos-'+book)||'{}'); }catch(e){}
  try{ bm=JSON.parse(localStorage.getItem('th-bm-'+book)||'[]'); }catch(e){}
  [].forEach.call(wrap.querySelectorAll('.chap[data-ch]'),function(row){
    var ch=+row.getAttribute('data-ch');
    var slot=row.querySelector('.w');
    if(!slot) return;
    var p=pos[String(ch)];
    if(p && typeof p.t==='number' && p.t>0){
      var b=document.createElement('span');
      b.className='ch-badge';
      b.textContent=p.t>=95?'Done':(p.t+'%');
      slot.insertBefore(b, slot.firstChild);
    }
    if(bm.indexOf(ch)>-1){
      var s=document.createElement('span');
      s.className='ch-bm';
      s.title='Bookmarked';
      s.textContent='\u2605';
      slot.insertBefore(s, slot.firstChild);
    }
  });
})();

/* ---------------------------------------------------------------- lore & gallery filters */
(function(){
  var loreBar=document.getElementById('loreFilter');
  if(loreBar){
    var lInput=loreBar.querySelector('input[type="search"]');
    var lRows=[].slice.call(document.querySelectorAll('table.idx tbody tr'));
    var lCount=document.getElementById('loreCount');
    var stFilter='all', bkFilter='all';
    function filterLore(){
      var q=(lInput?lInput.value.trim().toLowerCase():'');
      var vis=0;
      lRows.forEach(function(tr){
        var txt=(tr.getAttribute('data-name')||tr.textContent||'').toLowerCase();
        var st=(tr.getAttribute('data-status')||'').toLowerCase();
        var bk=(tr.getAttribute('data-book')||'').toLowerCase();
        var ok=(!q || txt.indexOf(q)>-1) && (stFilter==='all' || st===stFilter) && (bkFilter==='all' || bk===bkFilter);
        tr.hidden=!ok;
        if(ok) vis++;
      });
      if(lCount) lCount.textContent=vis+' of '+lRows.length;
    }
    if(lInput) lInput.addEventListener('input', filterLore);
    [].forEach.call(loreBar.querySelectorAll('[data-lore-status]'),function(btn){
      btn.addEventListener('click',function(){
        stFilter=btn.getAttribute('data-lore-status');
        [].forEach.call(loreBar.querySelectorAll('[data-lore-status]'),function(x){x.classList.toggle('on',x===btn);});
        filterLore();
      });
    });
    [].forEach.call(loreBar.querySelectorAll('[data-lore-book]'),function(btn){
      btn.addEventListener('click',function(){
        bkFilter=btn.getAttribute('data-lore-book');
        [].forEach.call(loreBar.querySelectorAll('[data-lore-book]'),function(x){x.classList.toggle('on',x===btn);});
        filterLore();
      });
    });
    filterLore();
  }

  var galBar=document.getElementById('galFilter');
  if(galBar){
    var gFigs=[].slice.call(document.querySelectorAll('.gal figure.art'));
    var gCount=document.getElementById('galCount');
    var cat='all';
    function filterGal(){
      var vis=0;
      gFigs.forEach(function(f){
        var ok=(cat==='all' || (f.getAttribute('data-cat')||'')===cat);
        f.hidden=!ok;
        if(ok) vis++;
      });
      if(gCount) gCount.textContent=vis+' plate'+(vis===1?'':'s');
    }
    [].forEach.call(galBar.querySelectorAll('[data-gal-cat]'),function(btn){
      btn.addEventListener('click',function(){
        cat=btn.getAttribute('data-gal-cat');
        [].forEach.call(galBar.querySelectorAll('[data-gal-cat]'),function(x){x.classList.toggle('on',x===btn);});
        filterGal();
      });
    });
    filterGal();
  }
})();

/* ---------------------------------------------------------------- search */
(function(){
  var boxes=[].slice.call(document.querySelectorAll('.rail-search, .search'));
  if(!boxes.length) return;
  var idx=function(){ return window.SEARCH_INDEX||[]; };

  // lazily fetch the external index once, shared across both search inputs
  var loading=false, ready=false, waiters=[];
  function ensureIndex(cb, onErr){
    if(ready){ cb(); return; }
    waiters.push({cb:cb, onErr:onErr});
    if(loading) return;
    if(!window.SEARCH_URL){ ready=true; waiters.splice(0).forEach(function(w){w.cb();}); return; }
    loading=true;
    fetch(window.SEARCH_URL).then(function(r){
      if(!r.ok) throw new Error('HTTP '+r.status);
      return r.json();
    })
      .then(function(d){
        window.SEARCH_INDEX=d; ready=true; loading=false;
        waiters.splice(0).forEach(function(w){w.cb();});
      })
      .catch(function(){
        // file:// blocks fetch (CORS). Fall back to a classic script load of
        // search.js, which the browser allows from the same folder.
        var s=document.createElement('script');
        s.src=window.SEARCH_URL.replace(/search\.json.*$/,'search.js');
        s.onload=function(){
          ready=true; loading=false;
          waiters.splice(0).forEach(function(w){w.cb();});
        };
        s.onerror=function(){
          loading=false;
          waiters.splice(0).forEach(function(w){ if(w.onErr) w.onErr(); });
        };
        document.head.appendChild(s);
      });
  }

  function esc(str){
    return String(str||'').replace(/[&<>"]/g,function(c){
      return c==='&'?'&amp;':(c==='<'?'&lt;':(c==='>'?'&gt;':'&quot;'));
    });
  }
  function score(it,q){
    var t=(it.t||'').toLowerCase(), s=(it.s||'').toLowerCase();
    if(t.indexOf(q)===0) return 0;
    if(t.indexOf(q)>-1) return 1;
    if(s.indexOf(q)>-1) return 2;
    // multi-word: every term must appear somewhere
    var parts=q.split(/\s+/).filter(Boolean);
    if(parts.length>1 && parts.every(function(p){return t.indexOf(p)>-1||s.indexOf(p)>-1;})) return 3;
    return 99;
  }
  function snippet(it,q){
    var s=it.s||'', i=s.toLowerCase().indexOf(q);
    if(i<0){ var p=q.split(/\s+/)[0]; i=s.toLowerCase().indexOf(p); }
    if(i<0) return '';
    var a=Math.max(0,i-42), b=Math.min(s.length,i+q.length+62);
    var frag=(a>0?'…':'')+s.slice(a,b).trim()+(b<s.length?'…':'');
    return esc(frag);
  }

  boxes.forEach(function(box){
    var input=box.querySelector('input');
    var out=box.querySelector('.sresults');
    if(!input||!out) return;
    var sel=-1;

    function close(){ out.classList.remove('on'); sel=-1; }
    function draw(items,q){
      if(!items.length){ out.innerHTML='<div class="none">Nothing found.</div>'; out.classList.add('on'); return; }
      var root=document.body.getAttribute('data-root')||'';
      out.innerHTML=items.map(function(it,i){
        var sn=snippet(it,q);
        return '<a href="'+esc(root+it.u)+'" class="'+(i===sel?'sel':'')+'"><span>'+esc(it.t)+'</span>'+
               (sn?'<span class="sn">'+sn+'</span>':'')+
               '<span class="k">'+esc(it.k)+'</span></a>';
      }).join('');
      out.classList.add('on');
    }
    function runSearch(q){
      var hits=idx().map(function(it){ return {it:it,sc:score(it,q)}; })
                  .filter(function(x){ return x.sc<99; })
                  .sort(function(a,b){ return a.sc-b.sc||a.it.t.length-b.it.t.length; })
                  .slice(0,14).map(function(x){ return x.it; });
      sel=-1; draw(hits,q);
    }
    function draw2(links){
      links.forEach(function(l,i){ l.classList.toggle('sel',i===sel); });
      if(links[sel]) links[sel].scrollIntoView({block:'nearest'});
    }

    input.addEventListener('input',function(){
      var q=input.value.trim().toLowerCase();
      if(q.length<2){ close(); return; }
      ensureIndex(
        function(){ runSearch(q); },
        function(){ out.innerHTML='<div class="none">Search index could not be loaded. Try serving this folder over HTTP.</div>'; out.classList.add('on'); }
      );
    });
    input.addEventListener('keydown',function(e){
      var links=out.querySelectorAll('a');
      if(e.key==='Escape'){ close(); input.blur(); return; }
      if(!links.length) return;
      if(e.key==='ArrowDown'){ e.preventDefault(); sel=(sel+1)%links.length; draw2(links); }
      if(e.key==='ArrowUp'){ e.preventDefault(); sel=(sel-1+links.length)%links.length; draw2(links); }
      if(e.key==='Enter'&&sel>=0){ e.preventDefault(); links[sel].click(); }
    });
    document.addEventListener('click',function(e){ if(!box.contains(e.target)) close(); });
  });

  document.addEventListener('keydown',function(e){
    var tag=(document.activeElement && document.activeElement.tagName||'').toLowerCase();
    if(tag==='input'||tag==='textarea'||(document.activeElement&&document.activeElement.isContentEditable)) return;
    if(e.key==='/'&&!e.metaKey&&!e.ctrlKey&&!e.altKey){
      var topInput=document.querySelector('.topbar .search input');
      var rail=document.getElementById('rail');
      var railInput=document.querySelector('.rail-search input');
      var target=(topInput && topInput.offsetParent!==null)?topInput:railInput;
      if(!target) return;
      e.preventDefault();
      if(target===railInput && rail){
        rail.classList.add('open');
        document.body.classList.add('rail-open');
      }
      target.focus();
    }
  });
})();

/* ---------------------------------------------------------------- workspace gate */
(function(){
  var gate=document.getElementById('wsGate');
  var pane=document.getElementById('wsPane');
  if(!gate||!pane) return;
  var KEY='twoheavens-unlocked';
  if(sessionStorage.getItem(KEY)==='1'){ gate.remove(); pane.hidden=false; return; }
  var form=document.getElementById('wsForm');
  if(!form) return;
  form.addEventListener('submit',function(e){
    e.preventDefault();
    var v=form.querySelector('input').value.trim().toLowerCase();
    if(v===window.WS_PASS){
      sessionStorage.setItem(KEY,'1'); gate.remove(); pane.hidden=false;
    }else{
      form.querySelector('input').value='';
      form.querySelector('.err').hidden=false;
    }
  });
})();

/* Reading progress is drawn by the .progbar element created in the chapter
   chrome above. This block used to create a SECOND, unnamed bar on the same
   2px line at z-index 99 - invisible under the .progbar gradient at z-index 120,
   but it still ran its own scroll handler and wrote `width` every frame, which
   forces layout. Two bars, one visible. Removed. */

/* ---------------------------------------------------------------- font-size control */
(function(){
  var KEY='th-fs';
  var cur=100;
  try{ cur=parseFloat(localStorage.getItem(KEY)||'100')||100; }catch(e){}
  cur=Math.min(150,Math.max(85,cur));
  function apply(){
    document.documentElement.style.setProperty('--read-scale',(cur/100));
    var pr=document.querySelector('.prose');
    if(pr) pr.style.fontSize='calc(clamp(1.05rem,0.55vw + 0.92rem,1.17rem) * '+(cur/100)+')';
    var lbl=document.querySelector('[data-fs-label]');
    if(lbl) lbl.textContent=Math.round(cur)+'%';
    [].forEach.call(document.querySelectorAll('[data-fs]'),function(b){
      var d=parseInt(b.getAttribute('data-fs'),10);
      if(d<0) b.disabled=cur<=85;
      else if(d>0) b.disabled=cur>=150;
    });
  }
  apply();
  document.addEventListener('click',function(e){
    var b=e.target.closest('[data-fs]'); if(!b) return;
    var d=parseInt(b.getAttribute('data-fs'),10);
    cur=(d===0)?100:Math.min(150,Math.max(85,cur+d));
    try{ localStorage.setItem(KEY,String(cur)); }catch(e2){}
    apply();
  });
})();

/* ---------------------------------------------------------------- surface preference
   Opaque vs glass. Both are first-class; glass is the default because the light
   field behind it is the site's own aurora, but a reader who wants the original
   solid panels gets them back exactly, since the whole glass sheet is gated on
   html[data-surface="glass"]. */
(function(){
  var root=document.documentElement;
  var KEY='th-surface';
  function apply(s){
    root.setAttribute('data-surface',s);
    [].forEach.call(document.querySelectorAll('#surfaceSw button'),function(b){
      b.classList.toggle('on', b.dataset.s===s);
      b.setAttribute('aria-pressed', b.dataset.s===s ? 'true' : 'false');
    });
  }
  var saved=null;
  try{ saved=localStorage.getItem(KEY); }catch(e){}
  apply(saved==='opaque' ? 'opaque' : 'glass');

  var sw=document.getElementById('surfaceSw');
  if(sw) sw.addEventListener('click',function(e){
    var b=e.target.closest('button[data-s]');
    if(!b) return;
    try{ localStorage.setItem(KEY,b.dataset.s); }catch(e2){}
    apply(b.dataset.s);
  });
})();

/* ---------------------------------------------------------------- motion preference */
(function(){
  var root=document.documentElement;
  var KEY='th-motion';
  function apply(m){
    root.setAttribute('data-motion',m);
    [].forEach.call(document.querySelectorAll('#motionSw button'),function(b){
      b.classList.toggle('on', b.dataset.m===m);
      b.setAttribute('aria-pressed', b.dataset.m===m ? 'true' : 'false');
    });
  }
  // system preference is the default; an explicit choice overrides it
  var saved=null;
  try{ saved=localStorage.getItem(KEY); }catch(e){}
  var prefersReduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  apply(saved || (prefersReduced ? 'calm' : 'full'));

  var sw=document.getElementById('motionSw');
  if(sw) sw.addEventListener('click',function(e){
    var b=e.target.closest('button[data-m]');
    if(!b) return;
    try{ localStorage.setItem(KEY,b.dataset.m); }catch(e2){}
    apply(b.dataset.m);
  });
})();

/* ---------------------------------------------------------------- idle detection
   Two jobs: light the rail emblem after a stillness, and offer the way back
   to where the reader stopped. Both switch off on any input. */
(function(){
  var IDLE_MS=8000;      // emblem wakes
  var NUDGE_MS=90000;    // offer resume
  var idleT=null, nudgeT=null;
  var nudge=document.getElementById('idleNudge');

  // `wake` is bound to scroll, and scroll fires many times per frame. The old
  // version wrote classList on every event and cleared/re-armed two timers each
  // time - both cause a style recalc even when nothing changes. Measured: 50
  // class writes for 50 scroll frames, i.e. one per frame, for a state that
  // changes at most once every 8 seconds.
  var idleArmed=false;
  function wake(){
    // only touch the DOM when the state is actually different
    if(document.body.classList.contains('idle')){
      document.body.classList.remove('idle');
      idleArmed=false;
    }
    if(nudge && nudge.classList.contains('on')) nudge.classList.remove('on');
    if(idleArmed) return;          // timer already running; do not restart it
    idleArmed=true;
    clearTimeout(nudgeT);
    idleT=setTimeout(function(){
      document.body.classList.add('idle');
      idleArmed=false;
      nudgeT=setTimeout(showNudge, NUDGE_MS-IDLE_MS);
    }, IDLE_MS);
  }

  function showNudge(){
    if(!nudge) return;
    if(window.scrollY < 400) return;          // nothing to resume from up here
    if(!document.body.classList.contains('reading')) return;
    // report where in the chapter the reader stopped
    var de=document.documentElement;
    var max=de.scrollHeight-window.innerHeight;
    var pct=max>0 ? Math.round(window.scrollY/max*100) : 0;
    var slot=document.getElementById('ndPct');
    if(slot) slot.textContent=pct+'% through';
    nudge.classList.add('on');
  }

  ['mousemove','mousedown','keydown','wheel','touchstart','scroll'].forEach(function(ev){
    window.addEventListener(ev, wake, {passive:true});
  });
  wake();

  if(nudge){
    nudge.querySelector('button').addEventListener('click',function(){
      nudge.classList.remove('on');
    });
  }
})();

/* ---------------------------------------------------------------- scroll self-test
   Open any chapter with the jank parameter in the URL and this measures real
   scroll performance
   on the actual machine and browser, then prints a report to the console. Written
   because a headless browser on a fast machine reported a solid 60fps on a page
   that was visibly sluggish for a reader on integrated graphics - the only
   measurement that settles it is the one taken where the complaint came from.

   It reports the number that matters: how many frames took longer than 32ms,
   which is where scrolling stops feeling smooth. A handful is fine; dozens means
   something is repainting or relayouting.
*/
(function(){
  if(!/(^|[?&])jank([=&]|$)/.test(location.search)) return;
  function start(){
    setTimeout(function(){
      var frames=[], last=performance.now(), stop=false;
      function tick(){ var n=performance.now(); frames.push(n-last); last=n; if(!stop) requestAnimationFrame(tick); }
      requestAnimationFrame(tick);
      window.__jankStop=function(){
        stop=true;
        frames=frames.slice(3);
        var sorted=frames.slice().sort(function(a,b){return a-b;});
        var q=function(f){ return +(sorted[Math.min(sorted.length-1,Math.floor(sorted.length*f))]||0).toFixed(1); };
        var avg=frames.reduce(function(a,b){return a+b;},0)/frames.length;
        var slow=frames.filter(function(d){return d>32;}).length;
        var report={
          frames: frames.length,
          avgMs: +avg.toFixed(1),
          p95Ms: q(.95),
          worstMs: q(1),
          framesOver32ms: slow,
          percentSlow: +(slow/frames.length*100).toFixed(1),
          backdropFilters: 0,
          bigCompositedLayers: [],
          animations: []
        };
        document.querySelectorAll('*').forEach(function(e){
          var c=getComputedStyle(e);
          if((c.backdropFilter&&c.backdropFilter!=='none')) report.backdropFilters++;
          var r=e.getBoundingClientRect();
          if(r.width*r.height>400000 && c.animationName!=='none'){
            report.bigCompositedLayers.push((e.className||e.tagName)+' '+Math.round(r.width)+'x'+Math.round(r.height)+' anim:'+c.animationName);
          }
          if(c.animationName!=='none') report.animations.push(c.animationName);
        });
        report.animations=report.animations.filter(function(v,i,a){return a.indexOf(v)===i;});
        console.group('%cScroll self-test','color:#c9a45c;font-weight:bold');
        console.table(report);
        console.log('Drag the scrollbar while this is recording, then run window.__jankStop().');
        return report;
      };
      console.log('%cRecording scroll frames. Scroll the page, then run: window.__jankStop()',
                  'color:#c9a45c');
    }, 800);
  }
  // app.js is loaded at the end of body, so `load` may already have fired.
  if(document.readyState==='complete') start();
  else window.addEventListener('load', start);
})();




/* ---------------------------------------------------------------- reading surface
   Paper / Glass / Night. Persisted separately from th-surface: the browsing surface
   and the sheet you read on are independent choices, and a reader may well want
   glass panels in the library and parchment prose. */
(function(){
  var root=document.documentElement;
  var KEY='th-sheet';
  var VALID={paper:1,glass:1,night:1};
  function apply(v){
    if(!VALID[v]) v='paper';
    if(v==='paper') root.removeAttribute('data-sheet');
    else root.setAttribute('data-sheet',v);
    [].forEach.call(document.querySelectorAll('.sheet-sw button'),function(b){
      var on = (b.dataset.sh||'paper')===v;
      b.classList.toggle('on',on);
      b.setAttribute('aria-pressed', on?'true':'false');
    });
  }
  var saved=null;
  try{ saved=localStorage.getItem(KEY); }catch(e){}
  apply(saved||'paper');

  document.addEventListener('click',function(e){
    var b=e.target.closest?e.target.closest('.sheet-sw button'):null;
    if(!b) return;
    var v=b.dataset.sh||'paper';
    try{ localStorage.setItem(KEY,v); }catch(e2){}
    apply(v);
  });
})();


/* ---------------------------------------------------------------- reader account + comments (Supabase) */
(function(){
  var cfg = window.SITE_AUTH || {};
  var SB_URL = (cfg.url || '').replace(/\/+$/, '');
  var SB_KEY = cfg.anonKey || '';
  var HAS_SB = !!(SB_URL && SB_KEY);
  var SESS_KEY = 'th-sb-session';

  function escHtml(s){
    return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  function toast(msg){
    if(window.thToast){ window.thToast(msg); return; }
    var el=document.createElement('div');
    el.className='toast on';
    el.textContent=msg;
    document.body.appendChild(el);
    setTimeout(function(){ el.classList.remove('on'); setTimeout(function(){ el.remove(); },280); }, 3200);
  }
  window.thToast = toast;

  function loadSession(){
    try{ return JSON.parse(localStorage.getItem(SESS_KEY)||'null'); }catch(e){ return null; }
  }
  function saveSession(s){
    try{
      if(s) localStorage.setItem(SESS_KEY, JSON.stringify(s));
      else localStorage.removeItem(SESS_KEY);
    }catch(e){}
  }

  function displayName(user){
    if(!user) return 'Reader';
    var m = user.user_metadata || {};
    return m.display_name || m.full_name || m.user_name || (user.email ? user.email.split('@')[0] : 'Reader');
  }

  function parseHashSession(){
    if(!location.hash || location.hash.indexOf('access_token=') === -1) return;
    var p = new URLSearchParams(location.hash.slice(1));
    var at = p.get('access_token'), rt = p.get('refresh_token');
    if(!at || !HAS_SB) return;
    fetch(SB_URL + '/auth/v1/user', {
      headers: { 'apikey': SB_KEY, 'Authorization': 'Bearer ' + at }
    }).then(function(r){ return r.ok ? r.json() : null; }).then(function(u){
      if(!u || !u.id) return;
      saveSession({
        access_token: at,
        refresh_token: rt || '',
        expires_at: Math.floor(Date.now()/1000) + parseInt(p.get('expires_in')||'3600',10),
        user: u
      });
      if(history && history.replaceState) history.replaceState(null,'',location.pathname+location.search);
      syncAuthUI();
      toast('Signed in as ' + displayName(u));
    }).catch(function(){});
  }

  function ensureFreshSession(){
    var s = loadSession();
    if(!s || !s.access_token) return Promise.resolve(null);
    var now = Math.floor(Date.now()/1000);
    if(s.expires_at && s.expires_at - 60 > now) return Promise.resolve(s);
    if(!s.refresh_token || !HAS_SB){ saveSession(null); return Promise.resolve(null); }
    return fetch(SB_URL + '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      headers: { 'apikey': SB_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: s.refresh_token })
    }).then(function(r){
      if(!r.ok) throw new Error('Session expired');
      return r.json();
    }).then(function(data){
      var next = {
        access_token: data.access_token,
        refresh_token: data.refresh_token || s.refresh_token,
        expires_at: Math.floor(Date.now()/1000) + (data.expires_in || 3600),
        user: data.user || s.user
      };
      saveSession(next);
      return next;
    }).catch(function(){
      saveSession(null);
      syncAuthUI();
      return null;
    });
  }

  function sbFetch(path, opts){
    opts = opts || {};
    var headers = Object.assign({ 'apikey': SB_KEY }, opts.headers || {});
    if(opts.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
    return fetch(SB_URL + path, Object.assign({}, opts, { headers: headers }));
  }

  var modal = document.getElementById('authModal');
  var notice = document.getElementById('authNotice');
  var tabs = document.getElementById('authTabs');
  var form = document.getElementById('authForm');
  var nameWrap = document.getElementById('authNameWrap');
  var passWrap = document.getElementById('authPassWrap');
  var oauthBox = document.getElementById('authOauth');
  var profBox = document.getElementById('authProfile');
  var titleEl = document.getElementById('authTitle');
  var subEl = document.getElementById('authSub');
  var submitBtn = document.getElementById('authSubmit');
  var mode = 'signin';

  function setNotice(msg, kind){
    if(!notice) return;
    if(!msg){ notice.hidden = true; notice.textContent = ''; notice.className = 'auth-notice'; return; }
    notice.hidden = false;
    notice.textContent = msg;
    notice.className = 'auth-notice' + (kind ? ' ' + kind : '');
  }

  function setMode(m){
    mode = m;
    setNotice('');
    if(tabs){
      [].forEach.call(tabs.querySelectorAll('button'), function(b){
        var on = b.getAttribute('data-auth-tab') === m;
        b.classList.toggle('on', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
      });
    }
    var passInput = document.getElementById('authPass');
    var nameInput = document.getElementById('authName');
    if(nameWrap) nameWrap.hidden = (m !== 'signup');
    if(nameInput) nameInput.required = (m === 'signup');
    if(passWrap) passWrap.hidden = (m === 'reset');
    if(passInput){
      passInput.required = (m !== 'reset');
      passInput.setAttribute('autocomplete', m === 'signup' ? 'new-password' : 'current-password');
    }
    if(submitBtn){
      submitBtn.textContent = m === 'signup' ? 'Create account' : (m === 'reset' ? 'Send reset email' : 'Sign in');
    }
  }

  function syncAuthUI(){
    var s = loadSession();
    var user = s && s.user ? s.user : null;
    var name = user ? displayName(user) : 'Sign in';
    var ini = user ? name.charAt(0).toUpperCase() : '?';

    [].forEach.call(document.querySelectorAll('[data-auth-open]'), function(btn){
      btn.classList.toggle('signed', !!user);
      var av = btn.querySelector('.acct-av, .ic');
      var tx = btn.querySelector('.acct-lbl, .tx, .cmt-acct-lbl');
      if(av) av.textContent = user ? ini : '\u25c9';
      if(tx) tx.textContent = user ? name : 'Sign in';
    });

    if(modal && !modal.hidden){
      if(user){
        if(titleEl) titleEl.textContent = 'Reader account';
        if(subEl) subEl.textContent = 'Signed in on this browser.';
        if(tabs) tabs.hidden = true;
        if(form) form.hidden = true;
        if(oauthBox) oauthBox.hidden = true;
        if(profBox) profBox.hidden = false;
        var pAv = document.getElementById('profAvatar');
        var pNm = document.getElementById('profName');
        var pEm = document.getElementById('profEmail');
        var pIn = document.getElementById('profNewName');
        if(pAv) pAv.textContent = ini;
        if(pNm) pNm.textContent = name;
        if(pEm) pEm.textContent = user.email || '';
        if(pIn && !pIn.value) pIn.value = name;
      } else {
        if(titleEl) titleEl.textContent = 'Sign in to Land of Myths';
        if(subEl) subEl.textContent = 'Join discussions across chapters and lore notes.';
        if(tabs) tabs.hidden = false;
        if(form) form.hidden = false;
        if(oauthBox) oauthBox.hidden = !HAS_SB;
        if(profBox) profBox.hidden = true;
        if(!HAS_SB){
          setNotice('Reader accounts connect through Supabase. Add your Supabase URL and public anon key in Website/lib/config.py (see Website/SUPABASE_SETUP.md) to activate sign-in.');
        }
      }
    }

    var cForm = document.getElementById('cmtForm');
    var cCta = document.getElementById('cmtSigninCta');
    var cBan = document.getElementById('cmtBanner');
    if(cForm && cCta){
      if(!HAS_SB){
        cForm.hidden = true;
        cCta.hidden = true;
        if(cBan){
          cBan.hidden = false;
          cBan.textContent = 'Chapter & lore discussions require a Supabase URL and public anon key in Website/lib/config.py (see Website/SUPABASE_SETUP.md).';
        }
      } else {
        if(cBan) cBan.hidden = true;
        cForm.hidden = !user;
        cCta.hidden = !!user;
      }
    }
    document.dispatchEvent(new CustomEvent('th:auth', { detail: { user: user } }));
  }

  function openModal(initialMode){
    if(!modal) return;
    if(initialMode) setMode(initialMode);
    modal.hidden = false;
    syncAuthUI();
    var focusEl = modal.querySelector('input:not([hidden]), button[data-auth-close]');
    if(focusEl) setTimeout(function(){ try{ focusEl.focus(); }catch(e){} }, 30);
  }
  function closeModal(){
    if(modal) modal.hidden = true;
    setNotice('');
  }

  document.addEventListener('click', function(e){
    var op = e.target.closest('[data-auth-open]');
    if(op){ e.preventDefault(); openModal('signin'); return; }
    if(e.target.closest('[data-auth-close]')){ closeModal(); return; }
  });
  document.addEventListener('keydown', function(e){
    if(e.key === 'Escape' && modal && !modal.hidden) closeModal();
  });

  if(tabs){
    tabs.addEventListener('click', function(e){
      var b = e.target.closest('[data-auth-tab]');
      if(b) setMode(b.getAttribute('data-auth-tab'));
    });
  }

  if(form){
    form.addEventListener('submit', function(e){
      e.preventDefault();
      if(!HAS_SB){
        setNotice('Configure Supabase URL and anon key in Website/lib/config.py first.', 'err');
        return;
      }
      var email = (document.getElementById('authEmail').value || '').trim();
      var pass = document.getElementById('authPass').value || '';
      var dname = (document.getElementById('authName').value || '').trim();
      submitBtn.disabled = true;
      setNotice('');

      if(mode === 'reset'){
        sbFetch('/auth/v1/recover', {
          method: 'POST',
          body: JSON.stringify({ email: email })
        }).then(function(r){ return r.json().then(function(d){ return { ok: r.ok, d: d }; }); })
        .then(function(res){
          if(!res.ok) throw new Error(res.d.msg || res.d.error_description || 'Could not send reset email.');
          setNotice('Password reset instructions sent to ' + email + '.', 'ok');
        }).catch(function(err){
          setNotice(err.message, 'err');
        }).finally(function(){ submitBtn.disabled = false; });
        return;
      }

      if(mode === 'signup'){
        sbFetch('/auth/v1/signup', {
          method: 'POST',
          body: JSON.stringify({ email: email, password: pass, data: { display_name: dname } })
        }).then(function(r){ return r.json().then(function(d){ return { ok: r.ok, d: d }; }); })
        .then(function(res){
          if(!res.ok) throw new Error(res.d.msg || res.d.error_description || 'Sign-up failed.');
          if(res.d.access_token){
            saveSession({
              access_token: res.d.access_token,
              refresh_token: res.d.refresh_token || '',
              expires_at: Math.floor(Date.now()/1000) + (res.d.expires_in || 3600),
              user: res.d.user
            });
            syncAuthUI();
            closeModal();
            toast('Welcome, ' + displayName(res.d.user));
          } else {
            setNotice('Account created! Check ' + email + ' to confirm your address before signing in.', 'ok');
          }
        }).catch(function(err){
          setNotice(err.message, 'err');
        }).finally(function(){ submitBtn.disabled = false; });
        return;
      }

      sbFetch('/auth/v1/token?grant_type=password', {
        method: 'POST',
        body: JSON.stringify({ email: email, password: pass })
      }).then(function(r){ return r.json().then(function(d){ return { ok: r.ok, d: d }; }); })
      .then(function(res){
        if(!res.ok) throw new Error(res.d.error_description || res.d.msg || 'Invalid email or password.');
        saveSession({
          access_token: res.d.access_token,
          refresh_token: res.d.refresh_token || '',
          expires_at: Math.floor(Date.now()/1000) + (res.d.expires_in || 3600),
          user: res.d.user
        });
        syncAuthUI();
        closeModal();
        toast('Signed in as ' + displayName(res.d.user));
      }).catch(function(err){
        setNotice(err.message, 'err');
      }).finally(function(){ submitBtn.disabled = false; });
    });
  }

  [].forEach.call(document.querySelectorAll('[data-oauth]'), function(btn){
    btn.addEventListener('click', function(){
      if(!HAS_SB) return;
      var prov = btn.getAttribute('data-oauth');
      var redir = location.href.split('#')[0];
      location.href = SB_URL + '/auth/v1/authorize?provider=' + encodeURIComponent(prov) + '&redirect_to=' + encodeURIComponent(redir);
    });
  });

  var profForm = document.getElementById('profForm');
  if(profForm){
    profForm.addEventListener('submit', function(e){
      e.preventDefault();
      var newName = (document.getElementById('profNewName').value || '').trim();
      if(!newName || !HAS_SB) return;
      ensureFreshSession().then(function(s){
        if(!s) throw new Error('Please sign in again.');
        return sbFetch('/auth/v1/user', {
          method: 'PUT',
          headers: { 'Authorization': 'Bearer ' + s.access_token },
          body: JSON.stringify({ data: { display_name: newName } })
        }).then(function(r){ return r.json().then(function(d){ return { ok: r.ok, d: d, s: s }; }); });
      }).then(function(res){
        if(!res.ok) throw new Error(res.d.msg || 'Could not update display name.');
        res.s.user = res.d;
        saveSession(res.s);
        sbFetch('/rest/v1/profiles?id=eq.' + encodeURIComponent(res.s.user.id), {
          method: 'PATCH',
          headers: { 'Authorization': 'Bearer ' + res.s.access_token },
          body: JSON.stringify({ display_name: newName })
        }).catch(function(){});
        syncAuthUI();
        setNotice('Display name updated.', 'ok');
      }).catch(function(err){ setNotice(err.message, 'err'); });
    });
  }

  var signOutBtn = document.getElementById('authSignOut');
  if(signOutBtn){
    signOutBtn.addEventListener('click', function(){
      var s = loadSession();
      if(HAS_SB && s && s.access_token){
        sbFetch('/auth/v1/logout', { method: 'POST', headers: { 'Authorization': 'Bearer ' + s.access_token } }).catch(function(){});
      }
      saveSession(null);
      syncAuthUI();
      closeModal();
      toast('Signed out');
    });
  }

  /* ---- comments module ---- */
  var cmtWrap = document.getElementById('comments');
  if(cmtWrap){
    var pageId = cmtWrap.getAttribute('data-page-id') || location.pathname;
    var bookKey = cmtWrap.getAttribute('data-book-key') || '';
    var listEl = document.getElementById('cmtList');
    var countEl = document.getElementById('cmtCount');
    var cInput = document.getElementById('cmtInput');
    var cChar = document.getElementById('cmtChar');
    var cForm = document.getElementById('cmtForm');
    var cSend = document.getElementById('cmtSend');
    var cSpoiler = document.getElementById('cmtSpoiler');
    var replyBar = document.getElementById('cmtReplyBar');
    var replyTo = document.getElementById('cmtReplyTo');
    var cancelReply = document.getElementById('cmtCancelReply');
    var sortMode = 'newest';
    var replyParentId = null;
    var likedIds = {};
    var loadedRows = [];

    if(cInput && cChar){
      cInput.addEventListener('input', function(){ cChar.textContent = cInput.value.length + ' / 2000'; });
    }
    if(cancelReply){
      cancelReply.addEventListener('click', function(){
        replyParentId = null;
        if(replyBar) replyBar.hidden = true;
      });
    }

    function fmtDate(iso){
      try{
        var d = new Date(iso);
        return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
      }catch(e){ return ''; }
    }

    function renderComments(){
      if(countEl) countEl.textContent = String(loadedRows.length);
      if(!loadedRows.length){
        listEl.innerHTML = HAS_SB
          ? '<div class="cmt-empty">No comments yet. Be the first to leave a note.</div>'
          : '<div class="cmt-empty">Comments will appear here once Supabase is connected.</div>';
        return;
      }
      var s = loadSession();
      var uid = s && s.user ? s.user.id : null;
      var parents = loadedRows.filter(function(r){ return !r.parent_id; });
      var repliesByParent = {};
      loadedRows.forEach(function(r){
        if(r.parent_id){
          (repliesByParent[r.parent_id] = repliesByParent[r.parent_id] || []).push(r);
        }
      });

      function sortFn(a, b){
        if(sortMode === 'top') return (b.likes_count||0) - (a.likes_count||0) || (b.created_at.localeCompare(a.created_at));
        if(sortMode === 'oldest') return a.created_at.localeCompare(b.created_at);
        return b.created_at.localeCompare(a.created_at);
      }
      parents.sort(sortFn);

      function cardHtml(c, isReply){
        var liked = !!likedIds[c.id];
        var roleTag = c.author_role && c.author_role !== 'reader'
          ? '<span class="cmt-role">' + escHtml(c.author_role) + '</span>' : '';
        var spToggle = c.is_spoiler ? '<span class="cmt-spoiler-note" data-reveal>Spoiler &middot; click to reveal</span>' : '';
        var bodyCls = 'cmt-body' + (c.is_spoiler ? ' spoiler-hidden' : '');
        var delBtn = (uid && c.user_id === uid)
          ? '<button type="button" class="cmt-act del" data-cmt-del="' + escHtml(c.id) + '">Delete</button>' : '';
        var replyBtn = !isReply
          ? '<button type="button" class="cmt-act" data-cmt-reply="' + escHtml(c.id) + '" data-cmt-author="' + escHtml(c.author_name) + '">Reply</button>' : '';
        return '<article class="cmt-item' + (isReply ? ' is-reply' : '') + '">' +
          '<div class="cmt-meta"><span class="cmt-author">' + escHtml(c.author_name) + '</span>' + roleTag +
          '<span class="cmt-time">' + escHtml(fmtDate(c.created_at)) + '</span></div>' +
          spToggle +
          '<div class="' + bodyCls + '">' + escHtml(c.body) + '</div>' +
          '<div class="cmt-actions">' +
            '<button type="button" class="cmt-act' + (liked ? ' liked' : '') + '" data-cmt-like="' + escHtml(c.id) + '">&#9829; ' + (c.likes_count || 0) + '</button>' +
            replyBtn + delBtn +
          '</div></article>';
      }

      var out = [];
      parents.forEach(function(p){
        out.push(cardHtml(p, false));
        var kids = (repliesByParent[p.id] || []).slice().sort(function(a, b){ return a.created_at.localeCompare(b.created_at); });
        kids.forEach(function(k){ out.push(cardHtml(k, true)); });
      });
      listEl.innerHTML = out.join('');
    }

    function loadComments(){
      if(!HAS_SB){ renderComments(); return; }
      sbFetch('/rest/v1/comments?page_id=eq.' + encodeURIComponent(pageId) + '&select=id,page_id,parent_id,user_id,author_name,body,is_spoiler,likes_count,created_at&order=created_at.desc')
        .then(function(r){ if(!r.ok) throw new Error('load failed'); return r.json(); })
        .then(function(rows){
          loadedRows = Array.isArray(rows) ? rows : [];
          var uids = [];
          loadedRows.forEach(function(row){
            if(row.user_id && uids.indexOf(row.user_id) === -1) uids.push(row.user_id);
          });
          var roleReq = uids.length
            ? sbFetch('/rest/v1/profiles?id=in.(' + uids.join(',') + ')&select=id,role')
                .then(function(r3){ return r3.ok ? r3.json() : []; }).catch(function(){ return []; })
            : Promise.resolve([]);
          var s = loadSession();
          var likeReq = (s && s.user && loadedRows.length)
            ? sbFetch('/rest/v1/comment_likes?user_id=eq.' + encodeURIComponent(s.user.id) + '&comment_id=in.(' + loadedRows.map(function(x){ return x.id; }).join(',') + ')&select=comment_id', {
                headers: { 'Authorization': 'Bearer ' + s.access_token }
              }).then(function(r2){ return r2.ok ? r2.json() : []; }).catch(function(){ return []; })
            : Promise.resolve([]);
          return Promise.all([roleReq, likeReq]).then(function(res){
            var roleMap = {};
            (res[0] || []).forEach(function(p){ roleMap[p.id] = p.role; });
            loadedRows.forEach(function(row){ row.author_role = roleMap[row.user_id] || ''; });
            likedIds = {};
            (res[1] || []).forEach(function(l){ likedIds[l.comment_id] = true; });
            renderComments();
          });
        }).catch(function(){
          listEl.innerHTML = '<div class="cmt-empty">Could not load comments right now.</div>';
        });
    }

    [].forEach.call(cmtWrap.querySelectorAll('[data-cmt-sort]'), function(btn){
      btn.addEventListener('click', function(){
        sortMode = btn.getAttribute('data-cmt-sort');
        [].forEach.call(cmtWrap.querySelectorAll('[data-cmt-sort]'), function(x){ x.classList.toggle('on', x === btn); });
        renderComments();
      });
    });

    if(cForm){
      cForm.addEventListener('submit', function(e){
        e.preventDefault();
        if(!HAS_SB) return;
        var text = (cInput.value || '').trim();
        if(!text) return;
        cSend.disabled = true;
        ensureFreshSession().then(function(s){
          if(!s){ openModal('signin'); throw new Error('Sign in to comment'); }
          var payload = {
            page_id: pageId,
            book_key: bookKey,
            parent_id: replyParentId || null,
            user_id: s.user.id,
            author_name: displayName(s.user),
            body: text,
            is_spoiler: !!(cSpoiler && cSpoiler.checked)
          };
          return sbFetch('/rest/v1/comments', {
            method: 'POST',
            headers: { 'Authorization': 'Bearer ' + s.access_token, 'Prefer': 'return=representation' },
            body: JSON.stringify(payload)
          }).then(function(r){ return r.json().then(function(d){ return { ok: r.ok, d: d }; }); });
        }).then(function(res){
          if(!res.ok) throw new Error((res.d && res.d.message) || 'Could not post comment.');
          cInput.value = '';
          if(cChar) cChar.textContent = '0 / 2000';
          if(cSpoiler) cSpoiler.checked = false;
          replyParentId = null;
          if(replyBar) replyBar.hidden = true;
          loadComments();
          toast('Comment posted');
        }).catch(function(err){
          if(err.message !== 'Sign in to comment') toast(err.message);
        }).finally(function(){ cSend.disabled = false; });
      });
    }

    listEl.addEventListener('click', function(e){
      var sp = e.target.closest('[data-reveal], .cmt-body.spoiler-hidden');
      if(sp){
        var card = sp.closest('.cmt-item');
        var body = card && card.querySelector('.cmt-body');
        if(body) body.classList.remove('spoiler-hidden');
        var tag = card && card.querySelector('[data-reveal]');
        if(tag) tag.remove();
        return;
      }

      var rBtn = e.target.closest('[data-cmt-reply]');
      if(rBtn){
        if(!loadSession()){ openModal('signin'); return; }
        replyParentId = rBtn.getAttribute('data-cmt-reply');
        if(replyTo) replyTo.textContent = rBtn.getAttribute('data-cmt-author') || 'reader';
        if(replyBar) replyBar.hidden = false;
        if(cInput){ cInput.focus(); cInput.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
        return;
      }

      var lBtn = e.target.closest('[data-cmt-like]');
      if(lBtn){
        var cid = lBtn.getAttribute('data-cmt-like');
        ensureFreshSession().then(function(s){
          if(!s || !HAS_SB){ openModal('signin'); return; }
          var wasLiked = !!likedIds[cid];
          var req = wasLiked
            ? sbFetch('/rest/v1/comment_likes?comment_id=eq.' + encodeURIComponent(cid) + '&user_id=eq.' + encodeURIComponent(s.user.id), {
                method: 'DELETE', headers: { 'Authorization': 'Bearer ' + s.access_token }
              })
            : sbFetch('/rest/v1/comment_likes', {
                method: 'POST', headers: { 'Authorization': 'Bearer ' + s.access_token },
                body: JSON.stringify({ comment_id: cid, user_id: s.user.id })
              });
          req.then(function(r){
            if(!r.ok) return;
            likedIds[cid] = !wasLiked;
            loadedRows.forEach(function(row){
              if(row.id === cid) row.likes_count = Math.max(0, (row.likes_count||0) + (wasLiked ? -1 : 1));
            });
            renderComments();
          });
        });
        return;
      }

      var dBtn = e.target.closest('[data-cmt-del]');
      if(dBtn){
        var delId = dBtn.getAttribute('data-cmt-del');
        if(!confirm('Delete this comment?')) return;
        ensureFreshSession().then(function(s){
          if(!s || !HAS_SB) return;
          sbFetch('/rest/v1/comments?id=eq.' + encodeURIComponent(delId), {
            method: 'DELETE', headers: { 'Authorization': 'Bearer ' + s.access_token }
          }).then(function(r){
            if(!r.ok) return;
            loadedRows = loadedRows.filter(function(row){ return row.id !== delId && row.parent_id !== delId; });
            renderComments();
            toast('Comment deleted');
          });
        });
      }
    });

    document.addEventListener('th:auth', loadComments);
  }

  parseHashSession();
  ensureFreshSession().then(function(){ syncAuthUI(); });
})();
