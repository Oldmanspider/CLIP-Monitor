window.__ModuleLoader__.load({
  id:'@local/clip-monitor',
  factory(require){
    const React=require('react'),h=React.createElement;
    // Standalone CLIP widget. The host supplies only a shadow root and two snapshot methods.
function mountClipMonitor(root, api, options = {}) {
  const embedded = options.embedded === true;
  const frame = root.ownerDocument.createElement('div');
  frame.className = embedded ? 'clip embedded' : 'clip floating';
  const $ = id => frame.querySelector('#' + id);
  const all = selector => Array.from(frame.querySelectorAll(selector));
  frame.innerHTML = `
<style>
:host{display:block;pointer-events:none}
.clip{all:initial;display:block;pointer-events:none;direction:ltr;text-align:left;letter-spacing:normal;color-scheme:light;
 --ink:#1b3143;--secondary:#506a80;--glass:#fbfdffb8;--edge:#ffffffad;--sel:#203346;--on:#fff;--hair:#627d922c;--chip:#fff;--sample:#e4ebf5;--red:#ff786e;--spring:cubic-bezier(.25,1.26,.36,1);
 font:14px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei UI",sans-serif;font-variant-numeric:tabular-nums;-webkit-font-smoothing:antialiased}
*{box-sizing:border-box}
button,input{font:inherit;color:inherit}
.flex{display:flex;align-items:center;gap:10px}
.circle{border-radius:50%}
#stage{pointer-events:none}
.floating>#stage{position:fixed;inset:max(66px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right)) max(12px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left));z-index:2147483000}
.embedded>#stage{position:relative;width:100%;height:var(--clip-monitor-height,100dvh)}
button{font:inherit;color:inherit;cursor:pointer;background:none;border:none;padding:0;display:inline-flex;align-items:center;justify-content:center;gap:7px;white-space:nowrap;-webkit-tap-highlight-color:transparent;transition:background .18s,color .18s,transform .18s}
button:focus-visible{outline:3px solid #438bef;outline-offset:3px}button:active{transform:scale(.94)}button:hover{background:#839ab721}
svg{display:block;flex-shrink:0}.ico{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}.defs{position:absolute;width:0;height:0;overflow:hidden}
#island{position:absolute;isolation:isolate;left:50%;top:50%;transform:translate(-50%,-50%);color:#f8f8fb;background:linear-gradient(120deg,#191a1e -20%,#0d0e11 48%,#101114);box-shadow:0 30px 65px -16px #1325445c,0 10px 28px -10px #10253940,inset 0 0 0 1px #ffffff12,inset 0 1px 1px #ffffff26;overflow:hidden;user-select:none;-webkit-user-select:none;pointer-events:auto;cursor:grab;transition:width .51s var(--spring),height .51s var(--spring),border-radius .45s,left .46s var(--spring),top .46s var(--spring);--pad:28px}
#island.drag{cursor:grabbing;transition:none}#island.drag *{cursor:grabbing!important}#island[data-mode=mini]{cursor:pointer;box-shadow:0 12px 30px -8px #17283e66,inset 0 1px 2px #ffffff23}
#island .circle{color:#bbbdc6;background:#ffffff0e;width:31px;height:31px}#island .circle:hover{color:white;background:#ffffff23}#island .circle svg{width:16px;height:16px}
.layer{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);opacity:0;visibility:hidden;transition:opacity .12s,visibility .12s;pointer-events:none}
.layer.show{visibility:visible;opacity:1;pointer-events:auto;transition:opacity .25s .13s,visibility 0s}
#full{width:min(408px,var(--cap));padding:22px var(--pad) 24px}#full.wide{width:min(704px,var(--cap))}
.barhead,.pair,.eta,.event,.heading,.issue,.miniitem,.warning{display:flex;align-items:center;justify-content:space-between}.barhead{margin-bottom:23px}.barhead .flex{gap:8px}.barhead strong{font-size:16px;font-weight:600;letter-spacing:.1px}.barhead .ico.pulse{width:22px;height:22px;color:var(--c1);stroke-width:2.3}.metadata{font-size:11px;color:var(--muted);margin-left:2px}
.pair{font-size:14px;color:#dedfe5;line-height:1.1}.pair b{font-size:20px;letter-spacing:-.55px;line-height:1;font-weight:600}.tint,.pair b,.miniitem b{color:var(--accent)}
.track{height:7px;background:#ffffff14;border-radius:9px;margin-top:11px;overflow:hidden}.track i{height:100%;display:block;border-radius:9px;background:var(--accent);transform-origin:left;transition:width .6s}
.meter+.meter{margin-top:21px}.section{padding-top:20px;margin-top:23px;border-top:1px solid var(--line)}.heading{font-size:13px;letter-spacing:.4px;font-weight:500;color:#dbdbe1}.heading .flex{gap:7px}.heading svg{width:16px;height:16px;color:var(--muted)}.heading small,.sub,.delta{font-size:12px;color:var(--muted);font-weight:400;letter-spacing:0}
.eta{gap:9px;align-items:end}.time{display:flex;align-items:baseline;gap:6px;line-height:1.1;margin:7px 0 7px;white-space:nowrap;font-size:14px;color:#cacbd2}.time b{font-size:38px;letter-spacing:-1.8px;font-weight:550;color:white}.time b:not(:first-child){margin-left:3px}
.spark{width:31%;min-width:68px;text-align:right;align-self:flex-end}.spark svg{width:100%;height:42px;margin-bottom:5px;overflow:visible}.spark .sub{font-size:11px;white-space:nowrap}.spark path.trace{stroke-dasharray:250;animation:trace 1.2s ease both}@keyframes trace{from{stroke-dashoffset:250}to{stroke-dashoffset:0}}
.events{display:grid;gap:0;margin-top:11px}.event{position:relative;gap:13px;padding:6px 0 6px 19px;font-size:15px;line-height:21px}.event:before{content:'';position:absolute;left:1px;width:6px;height:6px;background:var(--c1);border-radius:50%;box-shadow:0 0 0 3px #63e6be12}.event:not(:last-child):after{content:'';position:absolute;left:3.5px;width:1px;top:calc(50% + 6px);height:calc(100% - 12px);background:#5ad4af44}.event time{font-weight:550}.event b{margin-left:auto;color:var(--c1);font-weight:550}.delta{font-size:11px;color:#9699a5}
.issues{display:grid;gap:7px;padding:12px 14px;margin-top:13px;background:#ff876512;border-radius:14px}.issue{font-size:12px;color:#ffc290;gap:8px}.issue:first-child{color:#ff8d83}.issue svg{width:14px;height:14px}.issue span{margin-right:auto}
#mini{width:min(296px,var(--cap));height:54px;gap:15px;border-radius:999px;padding:0 13px}#mini:hover{background:#ffffff09}#mini:active{transform:translate(-50%,-50%)}.miniitem{gap:6px;font-size:12px;color:#dadbe0}.miniitem b{font-size:14px;font-weight:600}.miniitem svg{width:20px;height:20px}.miniitem:last-child{border-left:1px solid #ffffff32;padding-left:15px;font-weight:550;font-size:13px;color:#f8f8fa}.miniitem:last-child svg{width:16px;height:16px}.alertDot{color:var(--red);font-size:14px}
#notice{width:min(326px,var(--cap));height:82px;padding:0 21px;gap:12px;text-align:left}#notice:active{transform:translate(-50%,-50%)}#notice .ico{width:23px;height:23px;color:var(--red)}#notice strong{font-size:14px}#notice small{display:block;color:#bdbdc7;margin-top:4px;font-size:12px}#notice b{font-size:23px;color:var(--red);margin-left:auto}
.rings{display:flex;align-items:center;gap:26px;justify-content:center}.dial{display:grid;place-items:center;width:45%;max-width:152px;aspect-ratio:1;position:relative;flex-shrink:0}.dial>*{grid-area:1/1}.dial svg{width:100%;height:100%}.dial .inner{width:76%;height:76%}.dial .ico{width:23px;height:23px;color:#d0d3da}.legend{display:grid;gap:16px}.legend .sub{display:flex;align-items:center;gap:6px}.legend .sub:before{content:'';width:7px;height:7px;background:var(--accent);border-radius:50%}.legend b{font-size:27px;line-height:1.1;font-weight:550;letter-spacing:-1px}.tiles{display:flex;gap:7px;margin-top:13px}.tiles .event{flex:1;flex-direction:column;padding:11px 0;gap:4px;background:#ffffff0a;border-radius:14px}.tiles .event b{margin:auto}.tiles .event:before,.tiles .event:after,.tiles .delta{display:none}
.split{display:grid;grid-template-columns:1fr 1.15fr;gap:28px}.split .section{padding:0;margin:0;border:0}.split .schedule{border-left:1px solid var(--line);padding-left:26px}.split .events{margin-top:8px}.split .time b{font-size:34px}.split .eta{margin-bottom:22px}.split .pair b{font-size:15px}.split .track{height:5px;margin-top:7px}.split .meter+.meter{margin-top:14px}.split .event{padding-block:12px}.split .spark{display:none}
.spin .ico{animation:spin .7s ease}@keyframes spin{to{transform:rotate(360deg)}}
.clip.narrow #island{--pad:20px}
.narrow .split{grid-template-columns:1fr;gap:20px}.narrow .split .schedule{border-left:0;padding:17px 0 0;border-top:1px solid var(--line)}.narrow .split .events{display:flex;gap:5px}.narrow .split .event{flex:1;flex-direction:column;gap:3px;padding:6px 0}.narrow .split .event b{margin:auto}.narrow .split .event:before,.narrow .split .event:after,.narrow .split .delta{display:none}.narrow .split .spark{display:block}
@media(max-height:760px),(max-width:380px){#full{padding-block:17px 18px}.section{margin-top:16px;padding-top:15px}.barhead{margin-bottom:16px}.meter+.meter{margin-top:15px}.track{margin-top:8px}.event{padding-block:4px}.events{margin-top:8px}.time b{font-size:33px}.dial{max-width:130px}}
.tiny #island{--pad:15px}.tiny .time b{font-size:28px}.tiny .miniitem:last-child{padding-left:7px}.tiny #mini{gap:8px}.tiny .rings{gap:14px}
.dial .inner{grid-area:1/1}.time{min-height:32px}
.clip{--panel:#101114;--fg:#f8f8fb;--recovery:#64ecc3;--amber:#ffc290;--surface:#101114;--frost:0px;--soft:color-mix(in srgb,var(--fg) 85%,transparent);--muted:color-mix(in srgb,var(--fg) 67%,transparent);--line:color-mix(in srgb,var(--fg) 12%,transparent);--rail:color-mix(in srgb,var(--fg) 10%,transparent);--fill:color-mix(in srgb,var(--fg) 6%,transparent);--hover:color-mix(in srgb,var(--fg) 14%,transparent)}
.clip[data-light-panel]{--red:#b52323;--amber:#934700}
#island{background:var(--surface);backdrop-filter:blur(var(--frost));-webkit-backdrop-filter:blur(var(--frost))}#island,.time b,.miniitem:last-child{color:var(--fg)}
#island .circle,.heading svg,.dial .ico,.miniitem:last-child>.ico,.schedule small{color:var(--c1)}
.event time,.event b,.event .delta{color:var(--recovery)}.event .delta{opacity:.82}
#island .circle,.tiles .event{background:var(--fill)}#island .circle:hover{background:var(--hover)}.track{background:var(--rail)}
.time,.heading,.pair,.miniitem,#notice small{color:var(--soft)}.miniitem:last-child{border-color:var(--line)}
.event:before{background:var(--recovery);box-shadow:0 0 0 3px color-mix(in srgb,var(--recovery) 10%,transparent)}.event:not(:last-child):after{background:color-mix(in srgb,var(--recovery) 33%,transparent)}
.issue{color:var(--amber)}.issue:first-child{color:var(--red)}.low{color:var(--red);margin-left:5px;font-size:11px;font-weight:600}
#settings{pointer-events:auto;--field:#fff;--sheet:#f8fafd;--sample:#e4ebf5;--focus:#326bc1;--warn:#975112;width:min(978px,calc(100vw - 36px));max-width:none;max-height:calc(100dvh - 36px);border:1px solid var(--edge);border-radius:30px;background:var(--sheet);color:var(--ink);box-shadow:0 32px 100px -20px #0c224772;padding:0;overscroll-behavior:contain;scrollbar-width:thin}
#settings::backdrop{background:#0b213b4d;backdrop-filter:blur(10px)}#settings[open]{animation:arrive .26s var(--spring)}@keyframes arrive{from{opacity:0;transform:translateY(10px) scale(.98)}}
.edit-grid{display:grid;grid-template-columns:minmax(0,1fr) 372px;min-height:542px}.preview{display:flex;flex-direction:column;background:var(--sample);min-width:0;overflow:hidden;position:relative}.preview-cap{position:absolute;inset:22px 24px auto;display:flex;align-items:center;justify-content:space-between;z-index:1;font-size:12px;color:var(--secondary)}.preview-cap button{border-radius:15px;padding:6px 11px;background:var(--glass)}
#canvas{position:relative;flex:1;min-height:0;margin:55px 12px 22px;overflow:visible}#canvas #stage{position:absolute;inset:0;margin:0;height:100%;min-height:0}#canvas #island{cursor:pointer;transform:translate(-50%,-50%) scale(var(--zoom,1));transform-origin:center;transition:none}#canvas #island .layer{transition:none}#canvas #gear{pointer-events:none}#canvas .track i,#canvas .trace{animation:none}
.edit{padding:24px;display:flex;flex-direction:column;gap:21px}.edit .row,.setting-head,.buttons,.color-row,.variants{display:flex;align-items:center;justify-content:space-between;gap:8px}.setting-head h2{font-size:19px;letter-spacing:.3px;margin:0}.edit h3{margin:0 0 10px;font-size:13px;font-weight:600}.edit .circle{background:var(--hair);width:29px;height:29px}.edit .circle:hover{background:var(--sel);color:var(--on)}.variants button{display:grid;justify-items:center;gap:6px;flex:1;padding:7px 4px 8px;background:var(--field);border:1px solid var(--hair);border-radius:14px;color:var(--secondary);font-size:12px}.variants button[aria-pressed=true]{color:var(--focus);box-shadow:inset 0 0 0 1px var(--focus);border-color:var(--focus);font-weight:600}.variants button:hover{border-color:var(--focus)}.variants svg{width:100%;height:56px;max-width:83px}.variants rect.case{fill:var(--panel);stroke:var(--hair)}
.edit .note{font-size:12px;color:var(--secondary);line-height:1.5;margin:9px 1px 0}.edit .note.warn{color:var(--warn)}.buttons{margin-top:auto;padding-top:16px;border-top:1px solid var(--hair)}.buttons button{font-size:13px;padding:9px 16px;border-radius:22px}.buttons #defaults{padding-inline:3px;margin-right:auto;color:var(--secondary)}#apply{color:var(--on);background:var(--sel);padding-inline:22px}#apply:disabled{opacity:.45;cursor:not-allowed}#apply:not(:disabled):hover{filter:brightness(1.18)}
@media(max-width:790px){#settings{width:min(450px,calc(100vw - 18px));max-height:calc(100dvh - 18px);border-radius:24px}.edit-grid{grid-template-columns:1fr;min-height:0}.preview{height:clamp(175px,33dvh,300px);position:sticky;top:0;z-index:2}.preview-cap{inset:9px 15px auto}#canvas{margin:37px 10px 10px}.edit{padding:15px 18px;gap:14px}.variants svg{height:42px}.buttons{padding-top:10px;position:sticky;bottom:0;background:var(--sheet);box-shadow:0 14px 0 var(--sheet)}.edit h3{margin-bottom:7px}}
[hidden]{display:none!important}#settings{width:min(1060px,calc(100vw - 30px));overflow:hidden}.edit-grid{grid-template-columns:minmax(0,1fr) 404px;height:min(724px,calc(100dvh - 38px));min-height:0}.edit{padding:0;gap:0;min-height:0;min-width:0}.setting-head,.buttons{padding:17px 22px;flex:none}.setting-head{border-bottom:1px solid var(--hair)}.buttons{margin:0;position:static;box-shadow:none}.scroller{min-height:0;overflow:auto;scrollbar-width:thin;overscroll-behavior:contain;padding:16px 22px;flex:1}.scroller>div+div{margin-top:17px}.variants svg{height:41px}.variants button{padding:6px;gap:3px}.edit h3{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:0 0 8px}.edit h3 span,.edit h3 output{font-weight:400;color:var(--secondary);font-size:12px}.themes{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px}.themes button,.colors button{border-radius:12px;font-size:12px;border:1px solid var(--hair);background:var(--field)}.themes button{flex-direction:column;gap:4px;padding:5px 2px;color:var(--secondary);font-size:11px}.theme-art{display:flex;align-items:center;justify-content:center;gap:3px;width:calc(100% - 6px);height:23px;border-radius:7px;background:var(--base);box-shadow:inset 0 0 0 1px #8193a52b}.theme-art i{background:var(--chip);width:9px;height:9px;border-radius:50%}.themes button[aria-pressed=true],.themes button:hover,.colors button:hover{border-color:var(--focus);color:var(--focus)}.themes button[aria-pressed=true]{box-shadow:inset 0 0 0 1px var(--focus)}.themes .custom{border-style:dashed;gap:4px}.themes .custom svg{height:23px}
.colors{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:7px}.colors button{grid-column:span 2;display:grid;grid-template-columns:23px minmax(0,1fr);gap:6px;padding:8px 6px;text-align:left}.colors button:nth-child(n+4){grid-column:span 3}.colors i,.sample-chip{display:block;width:23px;height:23px;background:var(--chip);border-radius:100%;box-shadow:inset 0 0 0 1px #8d96a64a}.colors small{display:block;color:var(--secondary);font:10px/1.45 Consolas,monospace}.edit .note{font-size:11px;margin-top:7px}
.range{display:flex;align-items:center;gap:10px;margin:5px 0;font-size:11px;color:var(--secondary)}.range input{appearance:none;-webkit-appearance:none;margin:0;flex:1;min-width:0;border-radius:10px;height:12px;box-shadow:inset 0 0 0 1px var(--hair);cursor:pointer}.range input::-webkit-slider-thumb{appearance:none;height:19px;width:19px;background:#fff;border:1px solid #61749040;border-radius:100%;box-shadow:0 2px 6px #10203344}.range input::-moz-range-thumb{height:18px;width:18px;background:white;box-shadow:0 2px 6px #10203344;border:1px solid #61749040;border-radius:100%}#transparency{background:linear-gradient(to right,var(--panel),transparent),repeating-conic-gradient(#d1d8e1 0 25%,#fff 0 50%) 0 / 10px 10px}
.swatches{display:grid;grid-template-columns:repeat(8,1fr);gap:11px 4px;justify-items:center}.swatches button,.parts button{background:var(--chip);border-radius:50%;width:26px;height:26px;box-shadow:inset 0 0 0 1px #8190a644}.swatches [aria-pressed=true],.parts [aria-pressed=true],.swatches button:hover,.parts button:hover{outline:2px solid var(--focus);outline-offset:2px}.parts{display:flex;gap:13px;align-items:center}.parts button{width:23px;height:23px}.part-desc{margin:9px 0 0;font-size:12px;color:var(--secondary)}
#wheel{position:relative;margin:8px auto 14px;width:clamp(144px,28vh,211px);max-width:92%;aspect-ratio:1;touch-action:none;border-radius:50%;cursor:crosshair;outline-offset:5px;background:radial-gradient(circle closest-side,#fff,transparent),conic-gradient(from 90deg,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00);box-shadow:0 4px 13px #0b213b14}
#wheel:before{content:'';position:absolute;inset:0;border-radius:50%;background:#000;opacity:var(--shade,0);pointer-events:none}#pin{width:17px;height:17px;position:absolute;border-radius:50%;border:2.5px solid white;box-shadow:0 0 0 1px #1115,0 2px 6px #1117;transform:translate(-50%,-50%);pointer-events:none;background:var(--chip)}
.hex-line{display:flex;align-items:center;gap:10px;font-size:12px;color:var(--secondary)}.hex-line input{width:101px;background:var(--field);color:var(--ink);border-radius:10px;border:1px solid var(--hair);font:14px/1.5 Consolas,monospace;padding:6px 9px;text-transform:uppercase}.hex-line input[aria-invalid=true]{border-color:#ee7058}.hex-line button{margin-left:auto;color:var(--focus);padding:6px}.sample-chip{width:29px;height:29px}.back{font-size:13px;color:var(--focus)}.back svg{width:15px}.edit #pickerTip{min-height:16px}
@media(max-width:790px){#settings{width:min(460px,calc(100vw - 16px));max-height:calc(100dvh - 16px)}.edit-grid{grid-template-columns:1fr;grid-template-rows:min(31dvh,268px) minmax(0,1fr);height:min(940px,calc(100dvh - 20px))}.preview{height:auto;position:relative}.edit{padding:0}.setting-head,.buttons{padding:10px 16px}.scroller{padding:12px 16px}.setting-head h2{font-size:16px}.colors button{font-size:11px;grid-template-columns:19px 1fr;gap:4px}.colors i{width:19px;height:19px}.themes .theme-art i{width:7px;height:7px}#wheel{width:clamp(133px,21dvh,195px)}}
@media(max-width:375px){.scroller{padding-inline:10px}.colors,.themes{gap:4px}.colors button{padding-inline:4px}.colors small{font-size:9px}.swatches button{width:23px;height:23px}.buttons button{padding-inline:10px}.parts{gap:10px}}
@media(max-height:510px) and (min-width:590px){.edit-grid{grid-template-columns:minmax(0,1fr) min(56%,355px);grid-template-rows:1fr}.setting-head,.buttons{padding:7px 12px}#settings{width:calc(100vw - 14px)}}
@media(prefers-reduced-motion:reduce){*,*:before,*:after{animation-duration:.001ms!important;transition:none!important}}
#settings{
 --ink:var(--dsw-alias-label-primary,#1b3143);--secondary:var(--dsw-alias-label-secondary,#506a80);
 --field:var(--dsw-alias-bg-overlay,#fff);--sheet:var(--dsw-alias-bg-layer-1,#f8fafd);
 --sample:var(--dsw-alias-bg-base,#e4ebf5);--hair:var(--dsw-alias-border-l1,#627d922c);
 --edge:var(--hair);--glass:var(--field);--focus:var(--dsw-alias-brand-primary,#326bc1);
 --sel:var(--ink);--on:var(--sheet);--warn:color-mix(in srgb,#ed892d 60%,var(--ink));
}
#settings::backdrop{pointer-events:auto}
.preview{background:radial-gradient(ellipse at 80% 15%,color-mix(in srgb,var(--focus) 12%,transparent),transparent 67%),var(--sample)}
#canvas #stage{z-index:0}
#island:not([data-mode]),#island.instant{transition:none}
#island:not([data-mode]){visibility:hidden}
#full{max-height:var(--limit);overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:var(--line) transparent}
#mini,#notice,.barhead{touch-action:none}
.floating #full:not(.scroll){touch-action:none}
.embedded #island,#canvas #island{cursor:pointer}
.metadata{white-space:nowrap;max-width:92px;overflow:hidden;text-overflow:ellipsis}
.issue,.status,.eta .sub{overflow-wrap:anywhere;white-space:normal;min-width:0}
.status{display:flex;align-items:flex-start;gap:8px;font-size:13px;line-height:1.6;color:var(--soft);background:var(--fill);border-radius:15px;padding:13px 14px;margin-bottom:18px;white-space:pre-line}
.status svg{margin-top:1px;color:var(--amber)}.status small{display:block;color:var(--muted);margin-top:4px}
.issues{grid-template-columns:minmax(0,1fr)}.issue span{flex:1;min-width:0}.issue strong{font-weight:550}
.events>.sub{padding-top:3px}.tiles time,.narrow .split time{font-size:13px;text-align:center}
.eta>div:first-child,.split>div{min-width:0}.spark{width:auto;max-width:37%}.spark svg{max-width:110px;margin-left:auto}.spark .sub{font-size:11px}
.miniitem{gap:5px}.miniitem.low-value b{color:var(--red)}
#mini{gap:10px;width:min(320px,var(--cap));padding-inline:9px}.miniitem:last-child{padding-left:10px;gap:4px}
#mini .miniitem:last-child .alertDot{display:flex}.miniitem:last-child .alertDot svg{width:16px;height:16px}
#notice{white-space:normal}#notice.show{animation:arriveNotice .6s ease}
@keyframes arriveNotice{from{opacity:0}60%{opacity:1;background:color-mix(in srgb,var(--red) 16%,transparent)}}
#refreshBtn.spin svg{animation:spin .86s linear infinite}#refreshBtn:disabled{cursor:default}
.tiny .barhead .flex{gap:5px}.tiny .barhead strong{font-size:14px}.tiny .metadata{max-width:63px;font-size:10px}
.tiny #island .circle{width:27px;height:27px}.tiny .event{gap:7px;font-size:13px}
.tiny .miniitem{gap:3px;font-size:11px}.tiny .miniitem b{font-size:12px}.tiny .miniitem svg{width:17px;height:17px}
.micro .metadata,.micro #mini .miniitem svg,.micro .spark svg,.micro .delta{display:none}
.micro .eta{flex-wrap:wrap}.micro .spark{max-width:none}.micro #notice{padding:0 10px;gap:6px}
.micro #notice b{font-size:17px}.micro .dial{max-width:40%}.micro .legend b{font-size:22px}
@media(max-width:335px){.themes .theme-art i{width:6px;height:6px}.colors button{font-size:10px}.buttons button{padding-inline:8px}.hex-line{gap:5px}}
</style>
<svg class="defs" aria-hidden="true" xmlns="http://www.w3.org/2000/svg"><defs>
<symbol id="wave" viewBox="0 0 24 24"><path d="M2 10v4m5-8v12m5-15v18m5-14v10m5-7v4"/></symbol>
<symbol id="clock" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></symbol>
<symbol id="refresh" viewBox="0 0 24 24"><path d="M20 5v6h-6M4 19v-6h6M4.6 9a8 8 0 0 1 14-2L20 10M4 14l1.4 3a8 8 0 0 0 14-2"/></symbol>
<symbol id="up" viewBox="0 0 24 24"><path d="m6 15 6-6 6 6"/></symbol>
<symbol id="left" viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></symbol>
<symbol id="right" viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></symbol>
<symbol id="alert" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v6m0 3.6v.1"/></symbol>
<symbol id="cog" viewBox="0 0 24 24"><path d="M9.5 4 10 2h4l.5 2 2.2 1.3 2.2-.6 2 3.5L19.4 10v4l1.5 1.8-2 3.5-2.2-.6-2.2 1.3-.5 2h-4l-.5-2-2.2-1.3-2.2.6-2-3.5L4.6 14v-4L3.1 8.2l2-3.5 2.2.6Z"/><circle cx="12" cy="12" r="3.4"/></symbol>
<symbol id="closeIcon" viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></symbol>
</defs></svg>
<div id="stage">
<div id="island" aria-label="CLIP 额度监控">
 <button id="mini" class="layer" aria-label="展开额度监控"></button>
 <article id="full" class="layer">
  <div class="barhead"><div class="flex"><svg class="ico pulse"><use href="#wave"/></svg><strong>额度概览</strong><span class="metadata" id="meta"></span></div><div class="flex"><button id="refreshBtn" class="circle" aria-label="立即刷新" title="立即刷新"><svg class="ico"><use href="#refresh"/></svg></button><button id="gear" class="circle" title="外观设置" aria-label="外观设置" aria-haspopup="dialog"><svg class="ico"><use href="#cog"/></svg></button><button id="fold" class="circle" aria-label="收起为灵动岛" title="收起为灵动岛"><svg class="ico"><use href="#up"/></svg></button></div></div>
  <div id="content"></div>
 </article>
 <button id="notice" class="layer" aria-label="展开提醒详情"></button>
</div>
</div>
<dialog id="settings" aria-labelledby="settingsTitle">
 <div class="edit-grid">
  <section class="preview" aria-label="实时预览"><div class="preview-cap"><span>实时预览 · <span id="previewName"></span></span><button id="peek">预览胶囊</button></div><div id="canvas"></div></section>
  <section class="edit">
   <div class="setting-head"><h2 id="settingsTitle">外观设置</h2><button id="back" class="back" hidden><svg class="ico"><use href="#left"/></svg>返回外观设置</button><button id="dismiss" aria-label="取消并关闭" class="circle"><svg class="ico"><use href="#closeIcon"/></svg></button></div>
   <div class="scroller" id="overview">
   <div><h3>面板布局</h3><div class="variants" role="group" aria-label="面板布局">
    <button data-layout="0"><svg viewBox="0 0 90 62" aria-hidden="true"><rect class="case" x="21" y="2" width="48" height="58" rx="9"/><path d="M28 12H53M28 39H39M28 45H39M28 51H39M53 39H62M53 45H62M53 51H62" stroke="var(--c1)" stroke-width="2.4" stroke-linecap="round"/><path d="M28 19H45" stroke="var(--c2)" stroke-width="2.4" stroke-linecap="round"/><path d="M28 29h20" stroke="var(--fg)" stroke-width="4"/></svg>A · 纵向</button>
    <button data-layout="1"><svg viewBox="0 0 90 62" aria-hidden="true"><rect class="case" x="21" y="2" width="48" height="58" rx="9"/><g fill="none" stroke-width="2.7" stroke-linecap="round"><circle cx="38" cy="19" r="10" stroke="var(--c1)" stroke-dasharray="47 20" transform="rotate(-90 38 19)"/><circle cx="38" cy="19" r="5.7" stroke="var(--c2)" stroke-dasharray="20 17" transform="rotate(-90 38 19)"/><path d="M53 15h8M28 49h6m8 0h6m8 0h6" stroke="var(--c1)"/><path d="M53 23h8" stroke="var(--c2)"/></g><path d="M28 37h20" stroke="var(--fg)" stroke-width="4"/></svg>B · 双环</button>
    <button data-layout="2"><svg viewBox="0 0 90 62" aria-hidden="true"><rect class="case" x="3" y="13" width="84" height="36" rx="8"/><path d="M11 23H31" stroke="var(--fg)" stroke-width="4"/><g stroke-width="2.4" stroke-linecap="round"><path d="M11 33H33M50 23H59M50 31H59M50 39H59M72 23h7M72 31h7M72 39h7" stroke="var(--c1)"/><path d="M11 40H25" stroke="var(--c2)"/></g></svg>C · 横向</button>
   </div></div>
   <div><h3>主题预设<span id="themeName"></span></h3><div class="themes" id="themes"></div></div>
   <div><h3>自定义颜色<span>点击色块调色</span></h3><div class="colors" id="colors"></div></div>
   <div id="alphaControl"><h3><label for="transparency">背景透明度</label><output for="transparency" id="alphaValue"></output></h3><div class="range"><span>实色</span><input id="transparency" type="range" min="0" max="100" step="1" value="0"><span>透明</span></div><p class="note" id="advice" aria-live="polite"></p></div>
   </div>
   <div id="pickerPane" class="scroller" hidden>
    <div><h3>自定义颜色<span id="targetName"></span></h3><div id="parts" class="parts"></div><p class="part-desc" id="partDesc"></p></div>
    <div><h3>预设颜色</h3><div id="swatches" class="swatches"></div></div>
    <div><h3>色轮<span id="hsvValue"></span></h3><div id="wheel" tabindex="0" role="group" aria-label="色相与饱和度，左右键调色相，上下键调饱和度"><i id="pin"></i></div>
     <div class="range"><label for="value">亮度</label><input type="range" id="value" min="0" max="100" step="0.1"><output id="brightness" for="value"></output></div>
    </div>
    <div><div class="hex-line"><i class="sample-chip" id="sample"></i><label for="hex">HEX</label><input id="hex" type="text" maxlength="7" placeholder="#RRGGBB" spellcheck="false" autocomplete="off"><button id="resetPart">恢复此色</button></div><p id="pickerTip" class="note" aria-live="polite"></p></div>
   </div>
   <div class="buttons"><button id="defaults">恢复默认</button><button id="cancel">取消</button><button id="apply">应用</button></div>
  </section>
 </div>
</dialog>
`;
  root.append(frame);
  const island = $('island'), stage = $('stage'), full = $('full'), mini = $('mini'), notice = $('notice');
  const settings = $('settings'), canvas = $('canvas');
  const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
  const ico=name=>`<svg class="ico" aria-hidden="true"><use href="#${name}"/></svg>`;
  const themes=[
   ['灵动岛','#64ecc3','#b2a2ff','#64ecc3','#f8f8fb','#101114'],
   ['极夜','#73deff','#b0a2ff','#8ab9ff','#e7f2ff','#0c1830'],
   ['樱花','#ad3766','#7e53a6','#b74855','#45283e','#fff1f5'],
   ['森林','#66e2ac','#93cdc8','#f2d087','#faf4df','#102f28'],
   ['黑金','#ead29a','#edac4d','#ffebbc','#fff9ed','#0a0908'],
   ['极简白','#1857ae','#7046b9','#087151','#222c3c','#f5f8fb'],
   ['赛博朋克','#39f5fa','#ff76d9','#b2ff65','#faf4ff','#1b0c2c']
  ];
  const defaults=themes[0].slice(1);
  const colorOK=c=>typeof c==='string'&&/^#[0-9a-f]{6}$/i.test(c);
  const key = 'clip-monitor.widget.v1.' + (embedded ? 'embedded.' : 'floating.');
  function load(name) {
    try { return JSON.parse(localStorage.getItem(key + name)); } catch { return null; }
  }
  function save(name, value) {
    try { localStorage.setItem(key + name, JSON.stringify(value)); return true; } catch { return false; }
  }
  const saved = load('appearance');
  let variant = [0, 1, 2].includes(saved?.layout) ? saved.layout : 0;
  let palette = Array.isArray(saved?.colors) && saved.colors.length === 5 && saved.colors.every(colorOK)
    ? saved.colors.map(c => c.toLowerCase()) : [...defaults];
  let transparency = Number.isInteger(saved?.transparency) ? clamp(saved.transparency, 0, 100) : 0;
  const last = load('position');
  let pos = Number.isFinite(last?.x) && Number.isFinite(last?.y)
    ? { x: clamp(last.x, 0, 1), y: clamp(last.y, 0, 1) } : { x: 1, y: 0 };
  let mode = embedded || last?.expanded === true ? 'full' : 'mini';
  let beforeEdit, drag, alertTimer, disposed = false, refreshing = false;
  let data = {status: 'loading'};

  const finite = Number.isFinite;
  const list = v => Array.isArray(v) ? v : [];
  const validTime = t => finite(t) && t > 0 && t <= 8640000000000000;
  const quota = n => finite(n) && n >= 0 && n <= 100 ? n : null;
  const low = n => finite(n) && n < 20;
  const decimal = n => Number(n.toFixed(1));
  const percent = n => finite(n) ? decimal(n) + '%' : '—';
  const pad = n => String(n).padStart(2, '0');
  // Only escaped text and validated numbers from a snapshot enter HTML templates.
  function text(value) {
    if (typeof value !== 'string') return '';
    return value.slice(0, 1024).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  function stamp(at) {
    if (!validTime(at)) return '—';
    const date = new Date(at), today = new Date(), tomorrow = new Date();
    tomorrow.setDate(today.getDate() + 1);
    const day = date.toDateString() === today.toDateString() ? '' : date.toDateString() === tomorrow.toDateString()
      ? '明日 ' : (date.getMonth() + 1) + '/' + date.getDate() + ' ';
    return day + pad(date.getHours()) + ':' + pad(date.getMinutes());
  }
  function duration(min, compact = false) {
    if (!finite(min) || min < 0) return compact ? '待定' : '暂无预测';
    const h = Math.floor(min / 60), m = Math.floor(min % 60);
    if (compact) return (h ? h + 'h' : '') + m + 'm';
    return (h ? `<b>${h}</b>小时` : '') + `<b>${m}</b>分钟`;
  }
  function forecastTime() {
    return validTime(data.at) && finite(data.minutes) && data.minutes >= 0 ? data.at + data.minutes * 60000 : null;
  }
  const names = ['5 小时额度', '每周额度'];
  const tint = i => `--accent:var(--c${i + 1})`;
  function ring(p, inner = false) {
    return `<svg viewBox="0 0 100 100" class="${inner ? 'inner' : ''}" aria-hidden="true"><g fill="none" stroke-width="${inner ? 10 : 9}" transform="rotate(-90 50 50)">
      <circle cx="50" cy="50" r="44" stroke="var(--rail)"/>
      ${p > 0 ? `<circle cx="50" cy="50" r="44" stroke="var(--accent)" pathLength="100" stroke-dasharray="${p} 100" stroke-linecap="round"/>` : ''}</g></svg>`;
  }
  function meters(values) {
    return values.map((p, i) => `<div class="meter" style="${tint(i)}"><div class="pair"><span>${names[i]}${low(p) ? '<span class="low">偏低</span>' : ''}</span><b>${percent(p)}</b></div>
      <div class="track">${p === null ? '' : `<i style="width:${p}%"></i>`}</div></div>`).join('');
  }
  function rings(values) {
    return `<div class="rings"><div class="dial" style="${tint(0)}">${ring(values[0])}<div style="${tint(1)};display:contents">${ring(values[1], true)}</div>${ico('wave')}</div>
      <div class="legend">${values.map((p, i) => `<div style="${tint(i)}"><div class="sub">${names[i]}${low(p) ? '<span class="low">偏低</span>' : ''}</div><b class="tint">${percent(p)}</b></div>`).join('')}</div></div>`;
  }
  function trend() {
    const samples = list(data.trend).slice(-240);
    if (samples.length < 2 || !samples.every(n => finite(n) && n >= 0)) return '';
    const min = Math.min(...samples), max = Math.max(...samples);
    const y = n => max === min ? 38 : decimal(38 - (n - min) / (max - min) * 33);
    const path = 'M' + samples.map((n, i) => `${decimal(104 * i / (samples.length - 1))} ${y(n)}`).join(' L');
    return `<svg viewBox="0 0 110 44" style="color:var(--c1)" aria-hidden="true"><defs><linearGradient id="fade" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".24"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>
      <path d="${path}V44H0Z" fill="url(#fade)"/><path class="trace" d="${path}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><circle cx="104" cy="${y(samples[samples.length - 1])}" r="3" fill="currentColor"/></svg>`;
  }
  function forecast() {
    const at = forecastTime(), chart = trend();
    const rate = finite(data.rate) && data.rate >= 0 ? `<div class="sub">消耗 ${percent(data.rate)} / 小时</div>` : '';
    const line = data.minutes===0 ? '当前无可用账号' : validTime(at) ? `预计 ${stamp(at)} 耗尽` : text(data.reason);
    return `<div class="eta section"><div><div class="heading"><span class="flex">${ico('clock')}全池预计可用时长</span></div>
      <div class="time">${duration(data.minutes)}</div><div class="sub">${line}</div></div>
      ${chart || rate ? `<div class="spark" title="近 60 分钟累计消耗">${chart}${rate}</div>` : ''}</div>`;
  }
  function schedule() {
    const events = list(data.events).filter(e => e && validTime(e.at)).slice(0, 3);
    const rows = events.map(e => {
      const min = Math.ceil((e.at - Date.now()) / 60000);
      const delta = min <= 0 ? '待更新' : (min >= 60 ? Math.floor(min / 60) + ' 小时 ' : '') + min % 60 + ' 分后';
      const gain = finite(e.gain) && e.gain >= 0 ? '+' + e.gain.toFixed(1) + '%' : '—';
      return `<div class="event"><time>${stamp(e.at)}</time><span class="delta">${delta}</span><b>${gain}</b></div>`;
    }).join('');
    return `<div class="schedule section"><div class="heading"><span class="flex">${ico('refresh')}即将恢复</span><small>5 小时额度</small></div>
      <div class="events${variant === 1 ? ' tiles' : ''}">${rows || '<div class="sub">暂无恢复时间</div>'}</div></div>`;
  }
  function render() {
    const values = [quota(data.five), quota(data.week)];
    const issues = list(data.issues).filter(row => row && (typeof row.label === 'string' || typeof row.message === 'string'));
    const count = Number.isSafeInteger(data.total) && data.total >= 0 ? data.total + ' 个账号' : '';
    const state = ({ loading:'读取中', offline:'已离线', setup:'待配置', error:'读取失败' })[data.status];
    const hasQuota = values.some(finite);
    $('meta').textContent = refreshing ? '刷新中…' : state || count;
    $('meta').title = [count, validTime(data.at) ? '快照时间 ' + stamp(data.at) : ''].filter(Boolean).join(' · ');
    full.classList.toggle('wide', variant === 2);
    let content = '';
    if (state || data.message) {
      const setup = embedded ? '请在本机配置 CLIP Monitor 连接。' : '请前往「插件 → CLIP Monitor → 本机连接」完成配置。';
      const message = text(data.message) || (data.status === 'setup' ? setup : state);
      content += `<div class="status" role="status">${ico(data.status === 'loading' ? 'clock' : 'alert')}<span>${message}${hasQuota && validTime(data.at) ? `<small>快照时间 ${stamp(data.at)}</small>` : ''}</span></div>`;
    }
    if (hasQuota || settings.open) {
      if (variant === 2) content += `<div class="split"><div>${forecast()}${meters(values)}</div>${schedule()}</div>`;
      else content += (variant === 1 ? rings(values) : meters(values)) + forecast() + schedule();
    }
    if (issues.length) {
      content += `<div class="issues">${issues.map(row => `<div class="issue">${ico('alert')}<span><strong>${text(row.label)}</strong> ${text(row.message)}</span></div>`).join('')}</div>`;
    }
    const detail = state || (issues.length ? issues.length + ' 异常' : data.message?'请查看':'');
    const compact = values.map((p, i) => `<span class="miniitem${low(p) ? ' low-value' : ''}" style="${tint(i)}">${ring(p)}${i ? '7d' : '5h'} <b>${percent(p)}</b></span>`).join('') +
      `<span class="miniitem">${detail ? `<span class="alertDot">${ico(data.status === 'loading' ? 'clock' : 'alert')}</span>${detail}` : ico('clock') + duration(data.minutes, true)}</span>`;
    if (content !== previousContent) { $('content').innerHTML = content; previousContent = content; }
    if (compact !== previousCompact) { mini.innerHTML = compact; previousCompact = compact; }
    mini.setAttribute('aria-label', '展开额度监控，' + mini.textContent);
    mini.title = (state || issues.length ? detail + ' · ' : '') + '点击展开' + (embedded ? '' : '，拖动移动');
  }
  let previousContent, previousCompact;
  
  // Appearance editor. Only validated six-digit colors reach CSS variables.
  const fields=[['5 小时额度','图标、5 小时进度、百分比与消耗趋势'],['每周额度','每周进度条、圆环与百分比'],['即将恢复','恢复时间、倒计时、恢复量与时间轴'],['文字','标题、正文、续航数字和辅助文字'],['面板背景','展开面板、收缩胶囊与提醒的背景']];
  const swatches=[['薄荷绿','64ecc3'],['天空蓝','64b5ff'],['翡翠绿','34d399'],['冰川蓝','67e8f9'],['薰衣草紫','b2a2ff'],['樱花粉','ff9ecf'],['珊瑚红','ff786e'],['蜜桃橙','ffaa70'],['柠檬黄','fde047'],['香槟金','e8c98d'],['纯白','ffffff'],['银灰','cbd5e1'],['雾白','f1f5f9'],['石墨灰','303038'],['深空黑','101114'],['纯黑','000000']];
  const chip=(el,value)=>el.style.setProperty('--chip',value);
  let part=0,hsv={h:0,s:0,v:1};
  $('themes').innerHTML=themes.map(([name,...colors],i)=>`<button data-theme-index="${i}"><span class="theme-art" style="--base:${colors[4]}">${colors.slice(0,4).map(c=>`<i style="--chip:${c}"></i>`).join('')}</span>${name}</button>`).join('')+`<button class="custom" id="custom">${ico('cog')}自定义</button>`;
  $('colors').innerHTML=fields.map(([name,desc],i)=>`<button id="color${i}" title="${desc}"><i></i><span>${name}<small id="code${i}"></small></span></button>`).join('');
  $('parts').innerHTML=fields.map(([name],i)=>`<button id="part${i}" aria-label="调整${name}" title="${name}"></button>`).join('');
  $('swatches').innerHTML=swatches.map(([name,c],i)=>`<button id="swatch${i}" aria-label="${name} #${c}" title="${name} #${c.toUpperCase()}" style="--chip:#${c}"></button>`).join('');
  const themeButtons=all('[data-theme-index]');
  themeButtons.forEach((button,i)=>button.onclick=()=>{palette=themes[i].slice(1);paint()});
  fields.forEach((_,i)=>{$('color'+i).onclick=$('part'+i).onclick=()=>openPicker(i)});
  $('custom').onclick=()=>openPicker(part);
  $('transparency').oninput=e=>{transparency=Number(e.target.value);paint()};
  function luminance(hex){
   const [r,g,b]=hex.slice(1).match(/../g).map(v=>parseInt(v,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
   return .2126*r+.7152*g+.0722*b;
  }
  function paint(){
   const bg=luminance(palette[4]);
   frame.toggleAttribute('data-light-panel',bg>.18);
   palette.forEach((hex,i)=>{
    frame.style.setProperty(['--c1','--c2','--recovery','--fg','--panel'][i],hex);
    chip($('color'+i),hex);chip($('part'+i),hex);$('code'+i).textContent=hex.toUpperCase();
   });
   const rgb=palette[4].slice(1).match(/../g).map(x=>parseInt(x,16));
   frame.style.setProperty('--surface',`rgba(${rgb.join(',')},${(100-transparency)/100})`);
   frame.style.setProperty('--frost',Math.round(14*Math.sin(transparency*Math.PI/100))+'px');
   $('transparency').value=transparency;$('alphaValue').textContent=transparency+'%';
   const match=themes.findIndex(t=>palette.every((c,i)=>c===t[i+1]));
   themeButtons.forEach((b,i)=>b.setAttribute('aria-pressed',match===i));
   $('themeName').textContent=match<0?'自定义':themes[match][0];
   const low=palette.slice(0,4).map(luminance).map((v,i)=>(Math.max(bg,v)+.05)/(Math.min(bg,v)+.05)<(i===3?4.5:3)?fields[i][0]:'').filter(Boolean);
   const tip=low.length?low.join('、')+'与底色对比偏低。':transparency>50?'背景较透明，请留意实际背景上的文字对比度。':'';
   for(const id of ['advice','pickerTip']){
    $(id).classList.toggle('warn',!!tip);
    $(id).textContent=tip||(id==='advice'?'仅改变背景，文字与图标保持原有清晰度。':'拖动色轮或输入 HEX 色值，即时预览效果。');
   }
  }
  function toHSV(hex){
   const [r,g,b]=hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255);
   const v=Math.max(r,g,b),d=v-Math.min(r,g,b);
   let h=0;
   if(d)h=((v===r?(g-b)/d:v===g?(b-r)/d+2:(r-g)/d+4)*60+360)%360;
   return {h,s:v?d/v:0,v};
  }
  function fromHSV({h,s,v}){
   const channel=n=>{const k=(n+h/60)%6;return Math.round(255*v*(1-s*Math.max(0,Math.min(k,4-k,1)))).toString(16).padStart(2,'0')};
   return '#'+[5,3,1].map(channel).join('');
  }
  function updatePicker(keepText=false){
   const {h,s,v}=hsv,a=h*Math.PI/180,c=palette[part];
   $('pin').style.left=50+50*s*Math.cos(a)+'%';$('pin').style.top=50+50*s*Math.sin(a)+'%';
   $('wheel').style.setProperty('--shade',1-v);chip($('pin'),c);chip($('sample'),c);
   $('hsvValue').textContent=`色相 ${Math.round(h)%360}° · 饱和度 ${Math.round(s*100)}%`;
   $('value').style.background=`linear-gradient(to right,#000,${fromHSV({h,s,v:1})})`;
   $('value').value=v*100;$('brightness').textContent=Math.round(v*100)+'%';
   if(!keepText)$('hex').value=c.toUpperCase();
   $('hex').removeAttribute('aria-invalid');$('apply').disabled=false;
   fields.forEach((_,i)=>$('part'+i).setAttribute('aria-pressed',i===part));
   swatches.forEach(([,hex],i)=>$('swatch'+i).setAttribute('aria-pressed',c==='#'+hex));
   paint();
  }
  function openPicker(index){
   part=index;hsv=toHSV(palette[part]);
   if(part===4)$('pickerPane').insertBefore($('alphaControl'),$('pickerPane').children[1]);
   else $('overview').append($('alphaControl'));
   $('settingsTitle').hidden=true;$('overview').hidden=true;$('pickerPane').hidden=false;$('back').hidden=false;
   $('targetName').textContent=fields[part][0];$('partDesc').textContent=fields[part][1];
   updatePicker();$('pickerPane').scrollTop=0;$('part'+part).focus({preventScroll:true});
  }
  function overview(){
   $('overview').append($('alphaControl'));
   $('settingsTitle').hidden=false;$('overview').hidden=false;$('pickerPane').hidden=true;$('back').hidden=true;
   $('apply').disabled=false;$('hex').removeAttribute('aria-invalid');paint();
  }
  $('back').onclick=()=>{overview();$('color'+part).focus({preventScroll:true})};
  function setHex(hex,keep=false){palette[part]=hex.toLowerCase();hsv=toHSV(palette[part]);updatePicker(keep)}
  swatches.forEach(([,hex],i)=>$('swatch'+i).onclick=()=>setHex('#'+hex));
  $('resetPart').onclick=()=>setHex(defaults[part]);
  $('hex').oninput=e=>{
   const c='#'+e.target.value.trim().replace(/^#/,'');
   if(colorOK(c))setHex(c,true);
   else{$('apply').disabled=true;$('hex').setAttribute('aria-invalid','true');$('pickerTip').classList.add('warn');$('pickerTip').textContent='请输入 6 位十六进制色值，例如 #64ECC3。'}
  };
  $('hex').onblur=()=>{if(!$('apply').disabled)$('hex').value=palette[part].toUpperCase()};
  function useHSV(){palette[part]=fromHSV(hsv);updatePicker()}
  $('value').oninput=e=>{hsv.v=Number(e.target.value)/100;useHSV()};
  const wheel=$('wheel');
  function point(e){
   const r=wheel.getBoundingClientRect(),x=(e.clientX-r.left)/r.width*2-1,y=(e.clientY-r.top)/r.height*2-1;
   hsv.h=(Math.atan2(y,x)*180/Math.PI+360)%360;hsv.s=Math.min(1,Math.hypot(x,y));
   if(hsv.v===0)hsv.v=1;
   useHSV();
  }
  wheel.onpointerdown=e=>{if(e.isPrimary&&e.button===0){wheel.setPointerCapture(e.pointerId);point(e)}};
  wheel.onpointermove=e=>{if(wheel.hasPointerCapture(e.pointerId))point(e)};
  wheel.onkeydown=e=>{
   if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
   e.preventDefault();e.stopPropagation();const step=e.shiftKey?10:1;
   if(e.key==='ArrowLeft'||e.key==='ArrowRight')hsv.h=(hsv.h+(e.key==='ArrowRight'?step:-step)+360)%360;
   else hsv.s=clamp(hsv.s+(e.key==='ArrowUp'?step:-step)/100,0,1);
   useHSV();
  };
  function markLayout(){
   all('[data-layout]').forEach((b,i)=>b.setAttribute('aria-pressed',i===variant));
   $('previewName').textContent=['纵向','双环','横向'][variant]+'布局';
  }
  function chooseLayout(i){variant=i;markLayout();render();show('full')}
  all('[data-layout]').forEach((b,i)=>b.onclick=()=>chooseLayout(i));
  function startEdit() {
    if (settings.open) return;
    beforeEdit = {variant, colors: [...palette], transparency, width:stage.clientWidth};
    overview(); markLayout();
    $('overview').scrollTop = 0;
    canvas.append(stage);
    $('gear').disabled = $('refreshBtn').disabled = true;
    settings.showModal();
    render();show('full');
  }
  function finishEdit(commit) {
    if (!settings.open) return;
    let persisted = true;
    if (commit) persisted = save('appearance', {layout: variant, colors: palette, transparency});
    else {
      variant = beforeEdit.variant; palette = beforeEdit.colors; transparency = beforeEdit.transparency;
      paint();
    }
    settings.close();
    frame.insertBefore(stage, settings);
    $('gear').disabled = false;
    $('refreshBtn').disabled = refreshing;
    render(); show('full');
    $('gear').focus({preventScroll: true});
    if (!persisted) $('meta').textContent = '仅本次生效';
    nextAlert();
  }
  $('gear').onclick = startEdit;
  $('peek').onclick=()=>show(mode==='mini'?'full':'mini');
  $('defaults').onclick=()=>{palette=[...defaults];transparency=0;overview();chooseLayout(0)};
  $('apply').onclick=()=>finishEdit(true);
  $('dismiss').onclick=$('cancel').onclick=()=>finishEdit(false);
  settings.oncancel=e=>{e.preventDefault();if(!$('pickerPane').hidden)overview();else finishEdit(false)};
  settings.onclick=e=>{if(e.target===settings)finishEdit(false)};
  // The stage never receives pointer events. Only the visible island or open editor can.
  function place() {
    if (disposed) return;
    const W = stage.clientWidth, H = stage.clientHeight;
    if (!W || !H) return;
    const cap = settings.open ? Math.min(704,beforeEdit.width||704) : W;
    frame.classList.toggle('narrow', cap < 630);
    frame.classList.toggle('tiny', cap < 350);
    frame.classList.toggle('micro', cap < 278);
    island.style.setProperty('--cap', cap + 'px');
    island.style.setProperty('--limit', settings.open ? '630px' : H + 'px');
    full.classList.toggle('scroll', full.scrollHeight > full.clientHeight + 1);
    const node = $(mode), w = node.offsetWidth, h = node.offsetHeight;
    let x = W / 2, y = H / 2;
    if (settings.open) {
      const zoom = Math.min(1, (W - 12) / w, (H - 8) / h);
      island.style.setProperty('--zoom', Math.max(.1, zoom));
      $('peek').textContent = mode === 'mini' ? '预览面板' : '预览胶囊';
    } else if (!embedded) {
      x = clamp(pos.x * W, w / 2, W - w / 2);
      y = clamp(pos.y * H, h / 2, H - h / 2);
    }
    Object.assign(island.style, {
      width: w + 'px', height: h + 'px', left: x + 'px', top: y + 'px',
      borderRadius: (mode === 'full' ? Math.min(36, w / 9) : h / 2) + 'px'
    });
  }
  function show(next) {
    mode = next;
    island.dataset.mode = mode;
    for (const el of [full, mini, notice]) {
      el.classList.toggle('show', el.id === mode);
      el.inert = el.id !== mode;
    }
    place();
  }
  function rememberPosition() {
    if (!embedded && !settings.open) save('position', {...pos, expanded: mode === 'full'});
  }
  let ignoreClick = false;
  island.addEventListener('click', e => {
    if (ignoreClick && e.detail) { e.preventDefault(); e.stopPropagation(); return; }
    if (e.target.closest('#refreshBtn,#gear')) return;
    if (mode === 'notice') {
      clearTimeout(alertTimer);
      alertTimer=setTimeout(nextAlert,1600);
    }
    show(mode === 'full' ? 'mini' : 'full');
    rememberPosition();
    if (!e.detail) (mode === 'mini' ? mini : $('fold')).focus({preventScroll: true});
  }, true);
  // No document-wide shortcuts or drag listeners: never intercept typing outside the widget.
  frame.addEventListener('keydown', e => {
    e.stopPropagation();
    if (!settings.open && e.key === 'Escape' && mode === 'full') {
      show('mini'); rememberPosition(); mini.focus({preventScroll: true});
    }
  });
  island.onpointerdown = e => {
    ignoreClick = false;
    if (embedded || settings.open || mode === 'notice' || !e.isPrimary || e.button !== 0 ||
        e.target.closest('#refreshBtn,#fold,#gear')) return;
    if (e.pointerType === 'touch' && mode === 'full' && full.classList.contains('scroll') && !e.target.closest('.barhead')) return;
    const r = island.getBoundingClientRect();
    drag = {id:e.pointerId, x:e.clientX, y:e.clientY, dx:e.clientX-r.left-r.width/2, dy:e.clientY-r.top-r.height/2};
    island.setPointerCapture(e.pointerId);
  };
  island.onpointermove = e => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!ignoreClick && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return;
    ignoreClick = true;
    island.classList.add('drag');
    const r = stage.getBoundingClientRect();
    pos.x = clamp((e.clientX - r.left - drag.dx) / r.width, 0, 1);
    pos.y = clamp((e.clientY - r.top - drag.dy) / r.height, 0, 1);
    place();
  };
  island.onlostpointercapture = island.onpointerup = island.onpointercancel = e => {
    if (!drag || e.pointerId !== drag.id) return;
    drag = null;
    if (!ignoreClick) {queueMicrotask(nextAlert);return;}
    const r = island.getBoundingClientRect(), s = stage.getBoundingClientRect();
    if (r.left - s.left < 28) pos.x = 0;
    else if (s.right - r.right < 28) pos.x = 1;
    if (r.top - s.top < 28) pos.y = 0;
    else if (s.bottom - r.bottom < 28) pos.y = 1;
    island.classList.remove('drag');
    place(); rememberPosition();nextAlert();
  };

  // Queue simultaneous five-hour and weekly alerts. A cache read must not replay old ones.
  const pending = [];
  const seen = new Set(list(load('alerts')).filter(id => typeof id === 'string').slice(-100));
  function collectAlerts() {
    for (const a of list(data.alerts)) {
      if (!a || !['five', 'week'].includes(a.kind) || typeof a.id !== 'string' || !a.id || seen.has(a.id)) continue;
      if (validTime(a.at) && Date.now() - a.at > 5 * 60000) continue;
      if (!pending.some(p=>p.id===a.id)) pending.push(a);
    }
    nextAlert();
  }
  function nextAlert() {
    if (disposed || settings.open || drag || mode === 'notice' || !pending.length) return;
    const {kind,id} = pending.shift(), value = quota(data[kind]);
    seen.add(id);
    while (seen.size > 100) seen.delete(seen.values().next().value);
    save('alerts', [...seen]);
    if (!low(value)) { nextAlert(); return; }
    const after = mode, at = forecastTime();
    const title = names[kind === 'week' ? 1 : 0] + '不足';
    const detail = validTime(at) ? '全池预计 ' + stamp(at) + ' 耗尽' : '点击查看额度详情';
    notice.innerHTML = ico('alert') + `<div><strong>${title}</strong><small>${detail}</small></div><b>${percent(value)}</b>`;
    notice.setAttribute('aria-label', title + '，剩余 ' + percent(value) + '，' + detail);
    show('notice');
    alertTimer = setTimeout(() => { show(after); nextAlert(); }, 3200);
  }

  // A manual refresh supersedes any still-running cache read. Never poll the live source.
  let serial = 0, reading = false;
  async function update(manual = false) {
    if (disposed || refreshing || (reading && !manual)) return;
    const current = ++serial;
    const button = $('refreshBtn');
    reading = true;
    if (manual) {
      refreshing = button.disabled = true;
      button.classList.add('spin');
      $('meta').textContent = '刷新中…';
    }
    let result;
    try {
      result = manual ? await api.refresh() : await api.get();
    } catch { /* Don't leak transport errors or request details into the page. */ }
    if (disposed || current !== serial) return;
    reading = refreshing = false;
    button.disabled = settings.open;
    button.classList.remove('spin');
    data = ['ok', 'offline', 'setup', 'error'].includes(result?.status) ? result
      : {status:'error', message:'暂时无法读取额度，请稍后刷新。'};
    render(); place(); collectAlerts();
  }
  $('refreshBtn').onclick = () => update(true);
  island.classList.add('instant');
  paint(); render(); show(mode);
  const observer = new ResizeObserver(place);
  observer.observe(stage);
  observer.observe(full);
  const initialFrame = requestAnimationFrame(() => island.classList.remove('instant'));
  const poll = setInterval(() => update(), 15000);
  update();
  return function unmount() {
    if (disposed) return;
    disposed = true;
    clearInterval(poll); clearTimeout(alertTimer); cancelAnimationFrame(initialFrame);
    observer.disconnect();
    if (settings.open) settings.close();
    frame.remove();
  };
}

    const words={
      zh:{title:'本机连接',port:'CLIP 端口',interval:'采样间隔（秒）',key:'管理密钥',save:'保存并连接',clear:'移除连接',saved:'已保存，正在获取额度…',missing:'未配置',configured:'密钥已保存，留空沿用',wait:'请稍候…',failed:'无法访问 CLIP Monitor，请刷新页面或检查插件是否启用。',ok:'已连接，启用的 Codex 账号：',note:'仅连接本机 127.0.0.1。请使用 CLIP 管理密钥，不是模型 API Key。修改端口需重新输入。',notify:'桌面提醒',denied:'系统未授权桌面通知，仍会在灵动岛提醒。',confirm:'移除本机连接与已保存的管理密钥？',low:'额度低于 20%',weekly:'每周',short:'5 小时'},
      en:{title:'Local connection',port:'CLIP port',interval:'Polling interval (seconds)',key:'Management key',save:'Save and connect',clear:'Remove connection',saved:'Saved, loading usage…',missing:'Not configured',configured:'Leave blank to keep the stored key',wait:'Please wait…',failed:'CLIP Monitor is unavailable. Refresh or check the plugin.',ok:'Connected. Enabled Codex accounts: ',note:'Localhost only (127.0.0.1). Use the CLIP management key, not the model API key. Re-enter it if the port changes.',notify:'Desktop alerts',denied:'Desktop alerts unavailable. The pill still shows alerts.',confirm:'Remove the connection and stored management key?',low:'limit below 20%',weekly:'Weekly',short:'5-hour'}
    };
    const channel=new EventTarget();
    async function call(path,body){
      const response=await fetch('/clip-monitor/v1/'+path,{credentials:'same-origin',redirect:'error',cache:'no-store',
        method:body?'POST':'GET',headers:{'X-Clip-Monitor':'1','Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||'CLIP Monitor');
      return result;
    }
    const style={border:'1px solid var(--dsw-alias-border-l1)',borderRadius:10,padding:'8px 12px',background:'var(--dsw-alias-bg-layer-1)',color:'var(--dsw-alias-label-primary)',font:'inherit',minWidth:0};
    const opt='clip-monitor.desktop.v1';
    function desktopEnabled(){try{return localStorage.getItem(opt)==='on'}catch{return false}}
    function desktop(view,t){
      if(!desktopEnabled()||window.Notification?.permission!=='granted')return view;
      for(const a of view.alerts||[]){
        if(Date.now()-a.at>120000)continue;
        try{
          const k=opt+'.'+a.kind;
          if(localStorage.getItem(k)===a.id)continue;
          new Notification('CLIP Monitor',{tag:k,body:`${t(a.kind==='week'?'weekly':'short')} ${t('low')} · ${view[a.kind]}%`});
          localStorage.setItem(k,a.id);
        }catch{/* the pill remains available */}
      }
      return view;
    }
    function Overlay({t}){
      const ref=React.useRef(null);
      React.useEffect(()=>{
        const root=ref.current.shadowRoot||ref.current.attachShadow({mode:'open'});
        let dispose;
        const mount=()=>{
          dispose?.();root.replaceChildren();
          dispose=mountClipMonitor(root,{get:async()=>desktop(await call('snapshot'),t),refresh:async()=>desktop(await call('refresh',{}),t)});
        };
        mount();channel.addEventListener('connection',mount);
        return ()=>{channel.removeEventListener('connection',mount);dispose?.();root.replaceChildren()};
      },[t]);
      return h('div',{ref,style:{pointerEvents:'none'},'data-clip-monitor':'1.0.0'});
    }
    function Connection({t}){
      const [cfg,setCfg]=React.useState(null),[info,say]=React.useState(''),[busy,setBusy]=React.useState(false),[enabled,toggle]=React.useState(desktopEnabled);
      const key=React.useRef(null);
      React.useEffect(()=>{let mounted=true;call('settings').then(res=>{if(mounted)setCfg(res)}).catch(()=>{if(mounted)say(t('failed'))});return()=>{mounted=false}},[]);
      const submit=async clear=>{
        if(clear&&!window.confirm(t('confirm')))return;
        const payload=clear?{clear:true}:{port:Number(cfg.port),interval:Number(cfg.interval),key:key.current.value};
        key.current.value='';setBusy(true);say(t('wait'));
        try{
          const result=await call('connect',payload);setCfg(result);channel.dispatchEvent(new Event('connection'));
          if(clear){say(t('missing'));return}
          say(t('saved'));const v=await call('refresh',{});
          say(v.message||(v.status==='ok'?t('ok')+v.total:t('failed')));channel.dispatchEvent(new Event('connection'));
        }catch(e){say(e.message&&e.message.length<90&&!e.message.includes('<')?e.message:t('failed'))}finally{setBusy(false)}
      };
      async function switchNotify(){
        try{
          if(!enabled&&(!window.Notification||await Notification.requestPermission()!=='granted')){say(t('denied'));return}
          localStorage.setItem(opt,enabled?'off':'on');toggle(!enabled);say('');
        }catch{say(t('denied'))}
      }
      const field=(label,props)=>h('label',{style:{display:'grid',gap:5,flex:'1 1 135px',minWidth:0}},t(label),h('input',{...props,disabled:busy,style}));
      const number=(name,min,max)=>field(name,{type:'number',min,max,required:true,value:cfg[name],onChange:e=>setCfg({...cfg,[name]:e.target.value})});
      const row={display:'flex',alignItems:'center',gap:12,flexWrap:'wrap'};
      return h('section',{style:{...style,padding:18,fontSize:13,lineHeight:1.6}},h('strong',null,t('title')),
        h('p',{style:{color:'var(--dsw-alias-label-secondary)'}},t('note')),
        cfg&&h('form',{style:{display:'grid',gap:12},onSubmit:e=>{e.preventDefault();void submit(false)}},
          h('div',{style:row},number('port',1,65535),number('interval',30,3600)),
          field('key',{type:'password',ref:key,autoComplete:'new-password',required:!cfg.configured,placeholder:t(cfg.configured?'configured':'missing')}),
          h('div',{style:row},h('button',{type:'submit',disabled:busy,style:{...style,cursor:'pointer',color:'var(--dsw-alias-brand-primary)'}},t('save')),
            cfg.configured&&h('button',{type:'button',disabled:busy,style:{...style,cursor:'pointer'},onClick:()=>submit(true)},t('clear')),
            h('label',{style:row},h('input',{type:'checkbox',checked:enabled,onChange:switchNotify}),t('notify')))),
        h('div',{role:'status',style:{marginTop:10}},info||(!cfg?t('wait'):'')));
    }
    return {inject:['slots','locale'],apply(ctx){
      for(const [lang,dict] of Object.entries(words))ctx.effect(()=>ctx.locale.register('clip-monitor-ui',lang,dict));
      const t=ctx.locale.bind('clip-monitor-ui');
      ctx.slots.inject('shell.overlay',()=>ctx.slots.register({name:'shell.overlay',id:'clip-monitor-island',order:40,label:'CLIP Monitor'},()=>h(Overlay,{t})));
      ctx.slots.inject('plugins.bundle.config',()=>ctx.slots.register({name:'plugins.bundle.config',key:'@local/clip-monitor'},props=>props.view==='summary'?t('title'):h(Connection,{t})));
    }};
  }
});
