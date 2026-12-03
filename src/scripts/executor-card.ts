export {};
function $<T extends HTMLElement>(id: string): T { return document.getElementById(id) as T; }
const card = $<HTMLCanvasElement>('card'), crop = $<HTMLCanvasElement>('crop');
const ctx = card.getContext('2d')!, cc = crop.getContext('2d')!;
const status = $('status'), editor = $<HTMLFormElement>('editor');
const zoom = $<HTMLInputElement>('zoom');
const download = $<HTMLButtonElement>('download'), ios = $<HTMLButtonElement>('ios-save');
const dialog = $<HTMLDialogElement>('save-dialog');
const value = (id: string) => $<HTMLInputElement>(id).value.trim();
const signatureFonts = {
 yomogi: { family: 'Arc Yomogi', file: 'yomogi.ttf' },
 kleeone: { family: 'Arc Klee One', file: 'kleeone.ttf' },
 patrickhand: { family: 'Arc Patrick Hand', file: 'patrickhand.ttf' },
 nothingyoucoulddo: { family: 'Arc Nothing You Could Do', file: 'nothingyoucoulddo.ttf' },
 caveat: { family: 'Arc Caveat', file: 'caveat.ttf' },
 hidarikiki: { family: 'Arc Hidarikiki', file: 'hidarikiki.otf' },
 local: { family: 'Arc Local Signature', file: '' },
};
type SignatureFont = keyof typeof signatureFonts;
const fontInput = $<HTMLSelectElement>('signature-font');
const englishFontInput = $<HTMLSelectElement>('signature-font-en');
let signatureFont: SignatureFont = 'yomogi';
let signatureFontEn: SignatureFont = 'caveat';
let fontLoading = false, fontRequest = 0;
let localFace: FontFace | null = null, localLatinFace: FontFace | null = null;
const fontLoads = new Map<SignatureFont, Promise<void>>();
function loadSignatureFont(id: SignatureFont) {
 let promise=fontLoads.get(id);
 if(!promise){
 const spec=signatureFonts[id];
 promise=Promise.all([new FontFace(spec.family, `url(/assets/fonts/signatures/${spec.file})`).load(),new FontFace(spec.family+' Latin', `url(/assets/fonts/signatures/${spec.file})`,{unicodeRange:'U+0000-024F'}).load()]).then(faces=>{for(const face of faces)(document.fonts as FontFaceSet & { add(font: FontFace): FontFaceSet }).add(face);}).catch(error=>{fontLoads.delete(id);throw error;});
 fontLoads.set(id,promise);
 }
 return promise;
}
function signatureFamily(){return `"${signatureFonts[signatureFontEn].family} Latin", "${signatureFonts[signatureFont].family}", "Arc Yomogi", cursive`;}
function updateSignatureStyle(){ $<HTMLInputElement>('signature').style.fontFamily=signatureFamily(); }
for(const select of [fontInput,englishFontInput]) select.addEventListener('change',async()=>{
 const request=++fontRequest;
 fontLoading=true;draw();status.textContent='署名の書体を読み込み中…';
 try{await Promise.all([loadSignatureFont(fontInput.value as SignatureFont),loadSignatureFont(englishFontInput.value as SignatureFont)]);if(request!==fontRequest)return;
 signatureFont=fontInput.value as SignatureFont;signatureFontEn=englishFontInput.value as SignatureFont;updateSignatureStyle();fontLoading=false;draw();
 }catch{if(request!==fontRequest)return; fontInput.value=signatureFont;englishFontInput.value=signatureFontEn;fontLoading=false;draw();status.textContent='書体を読み込めませんでした。もう一度選択してください。';}
});

$<HTMLInputElement>('local-signature-font').addEventListener('change',async event=>{
 const input=event.target as HTMLInputElement, file=input.files?.[0];if(!file)return;
 const request=++fontRequest;fontLoading=true;draw();status.textContent='端末のフォントを読み込み中…';
 try{
 const data=await file.arrayBuffer();
 const face=await new FontFace('Arc Local Signature',data).load();
 const latinFace=await new FontFace('Arc Local Signature Latin',data,{unicodeRange:'U+0000-024F'}).load();
 if(request!==fontRequest)return;
 if(localFace)(document.fonts as FontFaceSet & { delete(font: FontFace): boolean }).delete(localFace);
 if(localLatinFace)(document.fonts as FontFaceSet & { delete(font: FontFace): boolean }).delete(localLatinFace);
 (document.fonts as FontFaceSet & { add(font: FontFace): FontFaceSet }).add(face);localFace=face;
 (document.fonts as FontFaceSet & { add(font: FontFace): FontFaceSet }).add(latinFace);localLatinFace=latinFace;
 fontLoads.set('local',Promise.resolve());
 for(const select of [fontInput,englishFontInput]){
 let option=select.querySelector<HTMLOptionElement>('option[value="local"]');
 if(!option){option=document.createElement('option');option.value='local';select.append(option);}
 option.textContent=`端末のフォント：${file.name}`;
 }
 signatureFont='local';fontInput.value='local';fontLoading=false;updateSignatureStyle();draw();
 }catch{if(request!==fontRequest)return;fontLoading=false;draw();status.textContent='フォントを読み込めませんでした。OTF・TTFファイルをご確認ください。';}
 finally{input.value='';}
});

const themes = { hakugin: { name: '白銀', english: 'SILVER', ink: '#172e55', path: '/assets/img/executor-card/hakugin/' } };
const theme = themes.hakugin;
const simpleThemes = {
 hakugin: { name:'白銀', english:'SILVER', ink:'#152c51', muted:'#45617d', asset:6 },
 seidou: { name:'青銅', english:'BRONZE', ink:'#10384a', muted:'#466b76', asset:7 },
 ougon: { name:'黄金', english:'GOLD', ink:'#24262e', muted:'#76633f', asset:8 },
 hakkin: { name:'白金', english:'PLATINUM', ink:'#f4f5f7', muted:'#c5cad3', asset:9 },
};
type SimpleCaste = keyof typeof simpleThemes;
const casteInput=$<HTMLSelectElement>('caste');
let simpleCaste:SimpleCaste='hakugin';
let portrait: HTMLImageElement | null = null, ready = false, busy = false, uploadVersion = 0;
let scale = 1, offsetX = 0, offsetY = 0, saveURL = '';
let assets: HTMLImageElement[] = [];
const OUTPUT_WIDTH = 1712, OUTPUT_HEIGHT = 1080; // 85.6 : 54, Japanese driving licence ratio
type Pattern = 'classic' | 'simple';
const testMode = document.body.dataset.testMode === 'true';
const pattern: Pattern = document.body.dataset.cardPattern === 'simple' ? 'simple' : 'classic';
const photoFrames = {
 classic: { x: 85, y: 185, w: 440, h: 620 },
 simple: { x: 62, y: 342, w: 439, h: 578 },
};
// Bronze has a slightly shorter printed photo frame than the other simple cards.
const bronzePhotoFrame = { ...photoFrames.simple, h: 572 };
let photo = photoFrames[pattern];
function updatePhotoFrame() {
 photo = pattern === 'simple' && simpleCaste === 'seidou' ? bronzePhotoFrame : photoFrames[pattern];
 crop.width = photo.w;
 crop.height = photo.h;
 clampPosition();
}
function updatePatternUI() {
 $<HTMLFieldSetElement>('simple-fields').disabled = pattern !== 'simple';
 casteInput.querySelectorAll<HTMLOptionElement>('option').forEach(option=>{option.disabled=pattern!=='simple' && option.value!=='hakugin';});
 casteInput.value=pattern==='simple'?simpleCaste:'hakugin';
 const current=pattern==='simple'?simpleThemes[simpleCaste]:theme;
 $('caste-preview-label').textContent=`${current.name} / ${current.english}`;
 $('number-label').textContent = pattern === 'simple' ? '登録番号' : '認定番号';
 $('preview-title').textContent = pattern === 'simple' ? '執行官証プレビュー・シンプル版' : '認定証プレビュー・装飾版';
}
updatePatternUI();
crop.width = photo.w; crop.height = photo.h;
const today = new Date();
$<HTMLInputElement>('issued').value = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
function loadImage(src: string) { return new Promise<HTMLImageElement>((resolve,reject) => { const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(new Error('画像を読み込めませんでした。JPEG・PNG・WebP形式の画像をお試しください。'));img.src=src; }); }
function clampPosition() {
 if(!portrait)return;
 const base=Math.max(photo.w/portrait.naturalWidth,photo.h/portrait.naturalHeight)*scale;
 const mx=(portrait.naturalWidth*base-photo.w)/2, my=(portrait.naturalHeight*base-photo.h)/2;
 offsetX=Math.max(-mx,Math.min(mx,offsetX));offsetY=Math.max(-my,Math.min(my,offsetY));
}
function drawPortrait(c:CanvasRenderingContext2D,x:number,y:number) {
 c.save();c.beginPath();
 if(pattern === 'simple') c.roundRect(x,y,photo.w,photo.h,16);
 else c.rect(x,y,photo.w,photo.h);
 c.clip();
 if(pattern==='simple' && !portrait){c.restore();return;}
 if(pattern!=='simple'){c.fillStyle='#e3edf5';c.fillRect(x,y,photo.w,photo.h);}
 if(portrait){const z=Math.max(photo.w/portrait.naturalWidth,photo.h/portrait.naturalHeight)*scale;const w=portrait.naturalWidth*z,h=portrait.naturalHeight*z;c.drawImage(portrait,x+(photo.w-w)/2+offsetX,y+(photo.h-h)/2+offsetY,w,h);}
 else {c.fillStyle='#7d96ac';c.textAlign='center';c.font='22px sans-serif';c.fillText('キャラクター画像',x+photo.w/2,y+photo.h/2);c.font='14px sans-serif';c.fillText('画像を選択してください',x+photo.w/2,y+photo.h/2+32);}
 c.restore();
}
const serif = '"Yu Mincho", "Hiragino Mincho ProN", "Noto Serif JP", serif';
let overflow = false;
function text(s:string,x:number,y:number,size:number,width:number,min=18,color=theme.ink,font=serif){
 ctx.fillStyle=color;ctx.textAlign='left';let n=size;ctx.font=`${n}px ${font}`;
 while(n>min && ctx.measureText(s).width>width){n--;ctx.font=`${n}px ${font}`;}
 if(ctx.measureText(s).width>width)overflow=true;
 ctx.save();ctx.beginPath();ctx.rect(x,y-size-4,width,size+20);ctx.clip();ctx.fillText(s,x,y);ctx.restore();
}
function line(x:number,y:number,w:number){ctx.strokeStyle='#789cb166';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+w,y);ctx.stroke();}
function label(jp:string,en:string,x:number,y:number,w=165){ctx.fillStyle=theme.ink;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+w-18,y);ctx.lineTo(x+w,y+18);ctx.lineTo(x+w,y+76);ctx.lineTo(x,y+76);ctx.closePath();ctx.fill();text(jp,x+18,y+33,25,w-28,18,'#f4f8ff');text(en,x+18,y+60,12,w-28,10,'#d4e4f6','serif');}
function drawClassic(){
 const [bg,texture,header,frame,emblem,stamp]=assets;
 // Both backgrounds contribute: blue perimeter with a light certificate interior.
 ctx.drawImage(texture,0,0,OUTPUT_WIDTH,OUTPUT_HEIGHT);ctx.drawImage(bg,32,32,OUTPUT_WIDTH-64,OUTPUT_HEIGHT-64);
 // Oversized watermark intentionally extends beyond the right edge.
 ctx.save();ctx.beginPath();ctx.rect(32,32,OUTPUT_WIDTH-64,OUTPUT_HEIGHT-64);ctx.clip();ctx.globalAlpha=.10;ctx.drawImage(emblem,1160,185,660,932);ctx.restore();
 // Preserve the ornamental frame corners with nine-slice composition.
 const sw=frame.naturalWidth,sh=frame.naturalHeight,b=100,W=OUTPUT_WIDTH,H=OUTPUT_HEIGHT;
 for(let row=0;row<3;row++)for(let col=0;col<3;col++){
 if(row===1&&col===1)continue;
 const sx=[0,b,sw-b][col],sy=[0,b,sh-b][row],sww=[b,sw-2*b,b][col],shh=[b,sh-2*b,b][row];
 ctx.drawImage(frame,sx,sy,sww,shh,[0,b,W-b][col],[0,b,H-b][row],[b,W-2*b,b][col],[b,H-2*b,b][row]);}
 // Header's transparent canvas has decoration only along its upper edge.
 ctx.drawImage(header,0,0,header.naturalWidth,285,28,26,1656,220);
 // Outline and soft shadow separate lettering from the ornamental rules.
 ctx.save();ctx.strokeStyle='#0b1b35';ctx.lineWidth=3;ctx.lineJoin='round';
 ctx.shadowColor='#061020';ctx.shadowBlur=5;ctx.shadowOffsetY=2;
 ctx.font='26px serif';ctx.strokeText('A E G I S   A R C',200,132);
 ctx.font='23px serif';ctx.strokeText('E X E C U T O R   C E R T I F I C A T E',660,132);
 // The ornament has stars at the left and centre; keep lettering in separate clear areas.
 text('A E G I S   A R C',200,132,26,310,22,'#edf7ff','serif');
 text('E X E C U T O R   C E R T I F I C A T E',660,132,23,730,18,'#edf7ff','serif');
 ctx.restore();
 drawPortrait(ctx,photo.x,photo.y);ctx.strokeStyle='#547a9b';ctx.lineWidth=3;ctx.strokeRect(photo.x-5,photo.y-5,photo.w+10,photo.h+10);ctx.lineWidth=1;ctx.strokeRect(photo.x-12,photo.y-12,photo.w+24,photo.h+24);
 text('アイギス・アーク',585,248,51,730);text('執行官認定証',580,332,72,740);
 text('AEGIS ARC EXECUTOR CERTIFICATE',585,375,20,730,12,theme.ink,'serif');line(580,405,740);
 const rows=[['名前','NAME',value('name'),value('name-en'),435],['カースト','CASTE',theme.name,theme.english,570],['能力','ABILITY',value('ability'),value('ability-en'),705]];
 for(const [jp,en,main,sub,y] of rows){const yy=Number(y);label(String(jp),String(en),580,yy);text(String(main),790,yy+52,53,530,20);text(String(sub),794,yy+90,17,520,12,theme.ink,'serif');line(580,yy+112,740);}
 label('発行日','ISSUE DATE',85,825,160);text(value('issued').replaceAll('-','.'),265,874,36,290);
 const m=value('birth-month'),d=value('birth-day');label('誕生日','BIRTHDAY',580,825,150);text(m&&d?`${m.padStart(2,'0')}.${d.padStart(2,'0')}`:'',755,874,36,410);
 label('認定番号','CERTIFICATE No.',85,915,200);text(value('number'),310,964,36,360);
 // Compact certification block: keep the small print and seal inside the lower margin.
 line(1200,827,350);
 text('アイギス・アーク執行官であることを認定する',1200,855,14,350,12,'#45617d');
 text('—  A E G I S   A R C  —',1288,883,15,260,12,'#45617d','serif');
 ctx.save();ctx.translate(1535,866);ctx.rotate(-7*Math.PI/180);ctx.globalAlpha=.88;
 ctx.drawImage(stamp,-64,-64,128,128);ctx.restore();
 }
function drawSimple() {
 const simpleTheme = simpleThemes[simpleCaste];
 const template = assets[simpleTheme.asset];
 ctx.drawImage(template,0,0,OUTPUT_WIDTH,OUTPUT_HEIGHT);
 drawPortrait(ctx,photo.x,photo.y);
 // Coordinates follow the supplied 1580 × 996 template; fixed labels remain untouched.
 ctx.save();ctx.scale(OUTPUT_WIDTH/1580,OUTPUT_HEIGHT/996);
 const sans = '"Hiragino Kaku Gothic ProN", "Yu Gothic", sans-serif';
 // Share each wide row between Japanese and English, with a clear gap.
 function bilingual(jp:string,en:string,y:number){
  const jpWidth=en?470:1000;
  text(jp,510,y,37,jpWidth,24,simpleTheme.ink,sans);
  const enX=jp?510+Math.min(ctx.measureText(jp).width,jpWidth)+40:510;
  text(en,enX,y,27,1530-enX,20,simpleTheme.ink,sans);
 }
 bilingual(value('name'),value('name-en'),330);
 // Caste names are already included in each supplied template.
 const m=value('birth-month'),d=value('birth-day');
 text(m&&d?`${m.padStart(2,'0')}.${d.padStart(2,'0')}`:'',995,466,36,510,20,simpleTheme.ink,sans);
 bilingual(value('ability'),value('ability-en'),600);
 text(value('buddy'),510,739,34,1000,18,simpleTheme.ink,sans);
 text(value('number'),510,899,26,185,12,simpleTheme.ink,sans);
 text(value('issued').replaceAll('-','.'),752,899,26,198,14,simpleTheme.ink,sans);
 text(value('signature'),1005,898,34,510,18,simpleTheme.ink,signatureFamily());
 ctx.restore();
}
function draw(){
 if(!ready)return;
 overflow=false;ctx.clearRect(0,0,OUTPUT_WIDTH,OUTPUT_HEIGHT);
 if(pattern==='simple') drawSimple(); else drawClassic();
 cc.clearRect(0,0,photo.w,photo.h);drawPortrait(cc,0,0);
 $('zoom-value').textContent=`${Math.round(scale*100)}%`;
 download.disabled=ios.disabled=overflow||busy||fontLoading;
 status.textContent=fontLoading?'署名の書体を読み込み中…':overflow?'文字が枠に収まりません。名前・英字表記・能力・番号・バディ・署名を短くしてください。':'プレビュー更新済み。保存ボタンから画像を作成できます。';
}
casteInput.addEventListener('change',()=>{
 if(pattern!=='simple')return;
 simpleCaste=casteInput.value as SimpleCaste;updatePhotoFrame();updatePatternUI();draw();
});
editor.addEventListener('input',()=>{if(ready)draw();});
zoom.addEventListener('input',()=>{scale=Number(zoom.value);clampPosition();draw();});
$('reset').addEventListener('click',()=>{scale=1;offsetX=offsetY=0;zoom.value='1';draw();});
$<HTMLInputElement>('portrait').addEventListener('change',async e=>{
 const input=e.target as HTMLInputElement,file=input.files?.[0];if(!file)return;
 const version=++uploadVersion;const url=URL.createObjectURL(file);status.textContent='画像を読み込み中…';
 try{const image=await loadImage(url);if(version!==uploadVersion)return;
 // Reduce very large phone photos before keeping them in the editor.
 const longest=Math.max(image.naturalWidth,image.naturalHeight);
 if(longest>2600){const c=document.createElement('canvas');const r=2600/longest;c.width=Math.round(image.naturalWidth*r);c.height=Math.round(image.naturalHeight*r);c.getContext('2d')!.drawImage(image,0,0,c.width,c.height);const reduced=await loadImage(c.toDataURL('image/png'));if(version!==uploadVersion)return;portrait=reduced;}else portrait=image;
 scale=1;offsetX=offsetY=0;zoom.value='1';zoom.disabled=false;draw();
 }catch(err){if(version===uploadVersion)status.textContent=(err as Error).message;}finally{URL.revokeObjectURL(url);input.value='';}
});
function move(x:number,y:number){if(!portrait||!ready)return;offsetX+=x;offsetY+=y;clampPosition();draw();}
const moves:Record<string,[number,number]>={left:[-10,0],right:[10,0],up:[0,-10],down:[0,10]};
document.querySelectorAll<HTMLButtonElement>('[data-move]').forEach(b=>b.addEventListener('click',()=>move(...moves[b.dataset.move!])));
crop.addEventListener('keydown',e=>{const m:Record<string,string>={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down'};if(m[e.key]){e.preventDefault();move(...moves[m[e.key]]);}});
let pointer:{id:number,x:number,y:number}|null=null;
crop.addEventListener('pointerdown',e=>{if(!portrait||pointer)return;pointer={id:e.pointerId,x:e.clientX,y:e.clientY};crop.setPointerCapture(e.pointerId);});
crop.addEventListener('pointermove',e=>{if(!pointer||pointer.id!==e.pointerId)return;const ratio=photo.w/crop.getBoundingClientRect().width;move((e.clientX-pointer.x)*ratio,(e.clientY-pointer.y)*ratio);pointer.x=e.clientX;pointer.y=e.clientY;});
for(const event of ['pointerup','pointercancel','lostpointercapture'])crop.addEventListener(event,()=>{pointer=null;});
function valid(){
 if(!editor.reportValidity())return false;
 const m=Number(value('birth-month')),d=Number(value('birth-day'));
 if(Boolean(m)!==Boolean(d)||(m&&new Date(2000,m-1,d).getMonth()!==m-1)){status.textContent='誕生日は実在する月・日を両方入力してください。';return false;}
 return true;
}
async function save(longPress:boolean){if(!ready||busy||fontLoading||overflow||!valid())return;busy=true;draw();status.textContent='保存用画像を生成中…';
 try{await document.fonts.ready;const blob=await new Promise<Blob>((resolve,reject)=>card.toBlob(b=>b?resolve(b):reject(new Error('画像を生成できませんでした。')),'image/png'));
 const isIOS=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 if(longPress||isIOS){if(saveURL)URL.revokeObjectURL(saveURL);saveURL=URL.createObjectURL(blob);$<HTMLImageElement>('save-image').src=saveURL;dialog.showModal();}
 else{const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`aegis-arc-executor${pattern==='simple'?'-simple':''}_${value('issued').replaceAll('-','')}.png`;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);}
 status.textContent=longPress||isIOS?'画像を長押しして「写真に保存」を選んでください。':'PNG画像を書き出しました。';
 }catch(err){status.textContent=(err as Error).message;}finally{busy=false;download.disabled=ios.disabled=overflow||fontLoading;}}
download.addEventListener('click',()=>save(false));ios.addEventListener('click',()=>save(true));
$('close-dialog').addEventListener('click',()=>dialog.close());
dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
dialog.addEventListener('close',()=>{ $<HTMLImageElement>('save-image').removeAttribute('src');if(saveURL)URL.revokeObjectURL(saveURL);saveURL=''; });
const loadingProgress=$<HTMLProgressElement>('loading-progress');
let loadedSteps=0,loadingFailed=false;
const totalSteps=testMode?15:14;
function loadingStep(){
 if(loadingFailed)return;
 loadedSteps++;const percent=Math.min(99,Math.floor(loadedSteps/totalSteps*100));
 loadingProgress.value=percent;
 $('loading-detail').textContent=`${percent}% · 素材と書体を準備しています`;
}
async function trackLoading<T>(promise:Promise<T>):Promise<T>{const result=await promise;loadingStep();return result;}
$('loading-retry').addEventListener('click',()=>location.reload());
async function init(){try{
 const response=await fetch('/base.svg');if(!response.ok)throw new Error('エンブレムを読み込めませんでした。');
 const doc=new DOMParser().parseFromString(await response.text(),'image/svg+xml');
 const svg=doc.documentElement;loadingStep();
 // Reuse emblem.astro's SVG gradient colouring approach with the official base.
 const ns='http://www.w3.org/2000/svg';const defs=doc.createElementNS(ns,'defs');
 defs.innerHTML='<linearGradient id="cardEmblem" x1="0%" y1="100%" x2="100%" y2="0%"><stop offset="0" stop-color="#62d9f5"/><stop offset=".48" stop-color="#254cab"/><stop offset="1" stop-color="#8465ce"/></linearGradient>';
 svg.prepend(defs);svg.querySelectorAll('path,polygon,rect,circle,ellipse,polyline').forEach(el=>{el.setAttribute('fill','url(#cardEmblem)');});
 const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'}));
 try{assets=await Promise.all(['background','texture','header','frame'].map(n=>loadImage(theme.path+n+'.png')).concat(loadImage(url),loadImage(theme.path+'stamp.png'),...Object.keys(simpleThemes).map(id=>loadImage(`/assets/img/executor-card/simple/${id}.png`))).map(trackLoading));}finally{URL.revokeObjectURL(url);}
 if(testMode){
 const testValues: Record<string,string> = {
 name: '猫塚 創', 'name-en': 'NEKOTSUKA SO', ability: '機械擬生化',
 'ability-en': 'MECHANICAL ANIMATION', 'birth-month': '12', 'birth-day': '1', number: 'TESTARC333',
 };
 for(const [id,v] of Object.entries(testValues)) $<HTMLInputElement>(id).value=v;
 portrait=await trackLoading(loadImage('/assets/img/executor-card/test-user.jpeg'));zoom.disabled=false;
 }
 await Promise.all([trackLoading(loadSignatureFont('yomogi')),trackLoading(loadSignatureFont('caveat'))]);updateSignatureStyle();
 await document.fonts.ready;ready=true;draw();loadingProgress.value=100;$('card-loading').hidden=true;$('card-preview').setAttribute('aria-busy','false');
 }catch(err){loadingFailed=true;loadingProgress.hidden=true;$('loading-label').textContent='カード素材を読み込めませんでした';$('loading-detail').textContent='通信環境を確認して、再読み込みしてください。';$('loading-retry').hidden=false;$('card-preview').setAttribute('aria-busy','false');status.textContent=`${(err as Error).message} ページを再読み込みしてください。`;}}
void init();
