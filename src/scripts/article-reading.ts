// Progressive enhancement for the static, fully readable article HTML.
const article = document.querySelector<HTMLElement>('[data-reading-article]');
const content = document.querySelector<HTMLElement>('[data-reading-content]');
const progress = document.querySelector<HTMLElement>('[data-reading-progress]');
const details = document.querySelector<HTMLDetailsElement>('[data-toc-details]');
const toc = document.querySelector<HTMLElement>('[data-article-toc]');
const nav = toc?.querySelector('ol');
const compact = window.matchMedia('(max-width: 880px)');
if (details && compact.matches) details.open = false;
compact.addEventListener('change', e=>{ if (details) details.open = !e.matches; });

if (article && content) {
  // Also handle raw HTML headings found in the historical Markdown.
  const used = new Set<string>();
  const headings = Array.from(content.querySelectorAll<HTMLElement>('h1,h2,h3,h4'));
  for (const heading of headings) {
    if (!heading.id) {
      const base = (heading.textContent ?? '').trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-|-$/g,'') || 'section';
      let id = base, n=2;
      while (document.getElementById(id) || used.has(id)) id = base+'-'+n++;
      heading.id = id;
    }
    used.add(heading.id);
  }
  // Rebuild the TOC from actual rendered headings, including legacy HTML headings.
  if (toc && headings.length) {
    const list = nav ?? document.createElement('ol');
    if (!nav) {
      toc.querySelector('.toc-empty')?.remove();
      toc.querySelector('nav')?.append(list);
    }
    list.replaceChildren();
    const baseDepth = Math.min(...headings.map(heading=>Number(heading.tagName.slice(1))));
    for (const heading of headings) {
      const item = document.createElement('li');
      item.style.setProperty('--toc-indent',String(Number(heading.tagName.slice(1))-baseDepth));
      const link = document.createElement('a');
      link.href = '#'+encodeURIComponent(heading.id);
      link.textContent = heading.textContent?.trim() || heading.id;
      link.setAttribute('data-toc-link','');
      item.append(link); list.append(item);
    }
  }

  const links = Array.from(toc?.querySelectorAll<HTMLAnchorElement>('[data-toc-link]') ?? []);
  const offsets = links.map(link=>{
    try { return document.getElementById(decodeURIComponent(link.hash.slice(1))); } catch { return null; }
  });
  let scheduled = false;
  function syncReading() {
    scheduled = false;
    const top = document.querySelector('.site-header')?.getBoundingClientRect().bottom ?? 80;
    const rect = article!.getBoundingClientRect();
    const fraction = Math.min(1, Math.max(0, (top-rect.top)/Math.max(1,rect.height-(window.innerHeight-top))));
    if (progress) progress.style.transform = 'scaleX('+fraction+')';
    let active = -1;
    for (let i=0;i<offsets.length;i++) if (offsets[i] && offsets[i]!.getBoundingClientRect().top <= top+32) active = i;
    links.forEach((link,index)=>{
      if (index===active) link.setAttribute('aria-current','location'); else link.removeAttribute('aria-current');
    });
  }
  const schedule = ()=>{ if (!scheduled) { scheduled=true; requestAnimationFrame(syncReading); } };
  window.addEventListener('scroll',schedule,{passive:true});
  window.addEventListener('resize',schedule,{passive:true});
  window.addEventListener('load',schedule,{once:true});
  schedule();
  toc?.addEventListener('click',event=>{
    if (compact.matches && event.target instanceof Element && event.target.closest('[data-toc-link]') && details) details.open=false;
  });

  for (const pre of content.querySelectorAll<HTMLPreElement>('pre')) {
    if (pre.parentElement?.classList.contains('article-code-wrap')) continue;
    const code = pre.querySelector('code');
    const wrap = document.createElement('div');
    wrap.className='article-code-wrap';
    pre.before(wrap);
    const toolbar=document.createElement('div');
    toolbar.className='article-code-toolbar';
    const lang=document.createElement('span');
    const className=code?.className ?? '';
    const language=className.match(/(?:language|lang)-([\w+-]+)/)?.[1] ?? pre.getAttribute('data-language') ?? 'CODE';
    lang.textContent=language.toUpperCase();
    const copy=document.createElement('button');
    copy.type='button'; copy.textContent='复制代码';
    copy.addEventListener('click',async()=>{
      try { await navigator.clipboard.writeText(code?.textContent ?? pre.textContent ?? ''); copy.textContent='已复制'; }
      catch { copy.textContent='复制失败，请手动选择'; }
      window.setTimeout(()=>{copy.textContent='复制代码';},1800);
    });
    toolbar.append(lang,copy); wrap.append(toolbar,pre);
  }

  const dialog=document.querySelector<HTMLDialogElement>('[data-image-dialog]');
  const preview=dialog?.querySelector<HTMLImageElement>('[data-image-preview]');
  const caption=dialog?.querySelector<HTMLElement>('[data-image-caption]');
  if (dialog && preview && typeof dialog.showModal==='function') {
    for (const img of content.querySelectorAll<HTMLImageElement>('img')) {
      img.loading='lazy'; img.decoding='async';
      if (img.closest('a,button')) continue;
      const button=document.createElement('button');
      button.type='button'; button.className='article-image-zoom'; button.textContent='放大图片 ↗';
      button.setAttribute('aria-label','放大图片'+(img.alt?'：'+img.alt:''));
      img.after(button);
      button.addEventListener('click',()=>{
        preview.src=img.currentSrc || img.src; preview.alt=img.alt;
        if (caption) caption.textContent=img.alt;
        dialog.showModal();
      });
    }
    dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close();});
    dialog.addEventListener('close',()=>{preview.removeAttribute('src');});
  }
}
