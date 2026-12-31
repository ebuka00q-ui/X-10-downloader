/* VIC-SOUND Monetization Engine — placement and provider adapter layer.
 * The Listener never embeds provider-specific ad code. A connected provider
 * registers window.VicSoundAdProviders[providerId]. Creator promotions use
 * the same placement interface and are never treated as verified rewards.
 */
(function (root) {
  'use strict';
  const placements = ['navigation','home-top','latest-top','favorites-top','bottom','listening','download'];
  let config = { enabled:false, provider:'none', placements:{} };
  const mounted = new Map();
  const providers = () => root.VicSoundAdProviders || {};
  const safeText = value => String(value == null ? '' : value).slice(0,500);
  function configure(next) {
    next = next && typeof next === 'object' ? next : {};
    const incoming = next.placements && typeof next.placements === 'object' ? next.placements : {};
    const clean = {};
    placements.forEach(name => { const value = incoming[name] ?? next[name]; if (value && typeof value === 'object' && value.enabled === true) clean[name] = { ...value }; });
    config = { enabled:next.enabled === true, provider:safeText(next.provider || 'none').toLowerCase(), placements:clean, creatorPromotions:Array.isArray(next.creatorPromotions) ? next.creatorPromotions : [] };
    return snapshot();
  }
  function snapshot() { return { enabled:config.enabled, provider:config.provider, placements:Object.keys(config.placements), creatorPromotionCount:config.creatorPromotions.length }; }
  function clear(name) { const old=mounted.get(name); if(old){try{old.destroy?.();}catch(_){} mounted.delete(name);} }
  async function mount(name, container, context={}) {
    clear(name); if(!container)return {filled:false,reason:'missing-container'};
    container.replaceChildren(); container.hidden=true;
    if(!config.enabled || !config.placements[name]?.enabled)return {filled:false,reason:'placement-disabled'};
    const slot={...config.placements[name],placement:name};
    const cssLength=v=>typeof v==='number'?`${v}px`:typeof v==='string'&&/^(0|\d+(?:\.\d+)?(?:px|rem|em|vh|vw|%))$/.test(v)?v:'';
    const h=cssLength(slot.height),w=cssLength(slot.maxWidth||slot.width),gap=cssLength(slot.gap),radius=cssLength(slot.borderRadius);
    if(h)container.style.minHeight=h;if(w)container.style.maxWidth=w;if(gap)container.style.margin=`${gap} auto`;if(radius)container.style.borderRadius=radius;
    const provider=providers()[safeText(slot.provider || config.provider).toLowerCase()];
    const mountFn=provider&&(provider.mount||provider.mountBanner);
    if(provider && typeof mountFn==='function'){
      try{const result=await mountFn.call(provider,{container,placement:name,settings:slot,context});const filled=result===true||result?.filled===true;if(filled){container.hidden=false;mounted.set(name,{destroy:result?.destroy});}return {filled,source:'provider'};}catch(_){return {filled:false,reason:'provider-unavailable'};}
    }
    // Creator-hosted promotion follows the same slot/placement contract.
    const promo=config.creatorPromotions.find(p=>p && p.enabled===true && (p.placements||[]).includes(name));
    if(promo){const card=document.createElement('a');card.className='vic-creator-promo';card.href=typeof promo.url==='string'&&/^https:\/\//i.test(promo.url)?promo.url:'#';card.target=card.href==='#'?'_self':'_blank';card.rel='noopener noreferrer';if(promo.image){const img=document.createElement('img');img.src=promo.image;img.alt=safeText(promo.title||'Promotion');card.append(img);}const title=document.createElement('b');title.textContent=safeText(promo.title||'Sponsored');card.append(title);if(promo.description){const desc=document.createElement('span');desc.textContent=safeText(promo.description);card.append(desc);}container.append(card);container.hidden=false;mounted.set(name,{destroy:()=>container.replaceChildren()});return {filled:true,source:'creator'};}
    return {filled:false,reason:'no-provider-or-promotion'};
  }
  async function showRewarded(context={}) { const id=safeText(context.provider || config.provider).toLowerCase();const provider=providers()[id];if(!config.enabled||!provider||typeof provider.showRewarded!=='function')return {verified:false,reason:'reward-provider-unavailable'};try{const result=await provider.showRewarded(context);return result?.verified===true&&typeof result.eventId==='string'?{verified:true,eventId:result.eventId}:{verified:false,reason:'reward-not-verified'};}catch(_){return {verified:false,reason:'reward-provider-error'};} }
  function destroy() { Array.from(mounted.keys()).forEach(clear); }
  root.VicSoundMonetizationEngine={configure,mount,showRewarded,destroy,getConfig:snapshot,placements};
})(window);
