// The main island follows the spine. Cheek markings live on a separate
// front projection. Paws and bibs take neutral fur from the small offcut.
const {sin,cos,min,max,exp,abs} = Math;
const clamp = v => max(0,min(1,v));
const mix = (a,b,f) => a+(b-a)*clamp(f);
const bell = v => exp(-v*v);
const runners = {rabbit:0, snow_hare:2, squirrel:1, otter:3, marmot:0};
const herd = ['cow','sheep','lost_lamb','deer','goat'];

export function fur(id,pixels,swatches) {
  const runner = id==='cat' || id in runners;
  if (!runner && !herd.includes(id)) return;
  const [,,white] = swatches;
  // Repeat the wool at a finer scale. Mirror alternate tiles so the
  // curls continue smoothly across the repeat on the flanks.
  const fleece = id==='sheep'||id==='lost_lamb' ? Buffer.from(pixels) : null;
  const pelt = swatches[runners[id]];
  // Match the high-contrast source paintings to the ear and muzzle pigments.
  const root = {rabbit:[179,110,64],marmot:[149,100,62],squirrel:[220,97,38],otter:[123,72,54]}[id];
  const tabby = id==='cat', cow = id==='cow';
  for(let y=0;y<256;y++) for(let x=0;x<256;x++) {
    const index = 3*(256*y+x);
    const wave = sin(x*.143)+.55*sin(.77*x+.1*y)+.48*cos(x*.37-y*.21);
    // A ragged warm undercoat, lighter than the brush strokes on the spine.
    const belly = (y-101+wave*5)/31;
    const ivory = white[index+1];
    for(let c=0;c<3;c++) {
      const k=index+c;
      let value=pixels[k];
      if(y<144) {
        if(pelt) {
          value = pelt[k];
          if(root) value = mix(value,root[c],id==='rabbit'?.42:.5);
          if(id==='snow_hare') value = mix(value,ivory+6*c,.7);
          if(id==='otter') value = 1.08*value;
          if(id==='marmot') value += 10;
          if(id!=='squirrel') value = mix(value,white[k],belly*(id==='marmot'?.44:.76));
        } else if(tabby || id==='deer') {
          value = .92*value+6;
          if(id==='deer') value = mix(value,white[k],bell((x-232)/16)*.16);
        } else if(cow) {
          // A smaller island of chestnut on the flank between the larger patches.
          const edge = ((x-115+wave*3)/24)**2 + ((y-60+5*sin(.13*x)+3*sin(.32*y))/25)**2;
          value = mix(value,[109,48,21][c]+.56*(ivory-216),3-2.8*edge);
          value = mix(value,white[k],(y-87+wave*3)/28);
        } else {
          if(fleece) {
            const u = Math.floor(abs(252-1.68*x+3*sin(.18*y)));
            const v = Math.floor(abs(138-1.62*y+2*sin(.11*x)));
            value = .18*value+.82*fleece[3*(256*v+u)+c];
          }
          value = (value-207)*1.28+199;
        }
        const ridge = .11*bell((y-24-wave*2)/17);
        value = value*(.98+ridge-.085*clamp((y-85)/45));
      } else if(x>69&&x<232) {
        // Textured parted hair, tear ducts and a pale brow either side of the nose.
        const x0=abs(x-151), blaze = (white[index+1]-209)/23;
        const f = x0+blaze*1.45+sin(y*.27);
        const brow = bell((x0-48)/19)*bell((y-173+.13*x0)/7);
        const rim = bell((x0-48)/17)*bell((y-188)/11);
        value = ivory*1.06+(c===0?12:c===2?-6:0);
        if (root) value = 244+(ivory-218)*.78+12*cos(f*.13+y*.05);
        if(cow) {
          const patch = (f-29-8*sin(.074*y)+4*cos(y*.16))/6;
          value=mix(value,[124,65,41][c]+blaze*10,min(patch,(216-y+wave*3)/11));
        }
        if(tabby) {
          value = mix([251,151,66][c]+blaze*9,white[k],max((y-198+wave*2)/16,(11-f-.23*(203-y))/5));
          const stroke = bell((f-7-.23*(184-y))/5)+bell((f-29-.33*(181-y))/5);
          const jaw = bell((y-193-.32*(62-f))/3)+bell((y-204-.2*(62-f))/3);
          value=mix(value,[127,55,21][c],max(stroke*clamp((186-y)/9),jaw*clamp((f-36)/24)));
        }
        if(id==='deer' || id==='goat') value*=1-.31*bell((f-35-.48*(205-y))/6)*bell((y-199)/26);
        value*=1+.19*brow-.32*rim;
      } else if(x<69&&y<191) {
        value = 126+.55*white[3*((y-144)*4*256+3*x)+c];
      } else if(tabby&&x>=232&&y<233) {
        const t = (y-149)/76;
        const rings = .5+.5*cos(10*Math.PI*t+.26*sin(.59*x)+.14*wave);
        const edge = clamp((rings-.33)*2.4);
        value=mix([248,156,61][c],[172,76,29][c],edge);
        value=mix(value,white[k],(t-.83)*10)+.48*(ivory-210);
      } else if(cow&&x>=232&&y<233) {
        const shine = bell((y-174)/5)+.58*bell((y-210)/7);
        const edge=bell((x-238)/1.4)+bell((x-249)/1.3);
        value = 184+shine*93+23*cos(.29*y)-edge*65+wave*6;
      }
      pixels[k]=min(255,max(0,Math.round(value)));
    }
  }
  groom(id,pixels);
}

// Groom into the painted colour, following the centre part of the face,
// the spine and the transition to the belly. Work in the existing UV atlas.
function groom(id,pixels) {
  const wool=id==='sheep'||id==='lost_lamb';
  const goat=id==='goat', white=id==='snow_hare';
  const tabby=id==='cat';
  const chestnut=['rabbit','marmot','otter','squirrel'].includes(id);
  let seed=3276;
  const next=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  for(let y=0;y<254;y++) for(let x=0;x<256;x++) {
    const k=3*(y*256+x);
    const side=abs(x-151);
    const jitter=1.7*sin(.35*x+.09*y)+.87*sin(.68*x-.12*y)+.67*cos(.92*y+x);
    const width=side+jitter;
    let gain=1, lift=0;
    if(y<144) {
      // A cooler, darker root line separates individual locks of fleece.
      if(wool || goat) {
        const shade=pixels[k+1];
        const contrast=(shade-209)*(wool?.26:.39);
        lift=contrast+(wool?-3:4);
      } else if(chestnut||white) {
        gain=1-.12*bell((y-13-jitter)/28)+.08*bell((y-77)/28);
        if(id==='marmot')gain-=.14*bell((y-25)/43);
      }
      if(tabby)gain=1-.12*bell((y-19)/20);
    } else if(x>69 && x<232) {
      // Teardrop around the eye, fawn blaze, pale cheek and dark lash line.
      const runner=id in runners||tabby;
      const eyeX=runner?(tabby?40:46):55, eyeY=runner?194:190;
      const dx=width-eyeX, dy=y-eyeY+.16*dx;
      const orbit=Math.hypot(dx,1.16*dy);
      if(!tabby) {
        gain-=.17*bell((orbit-11)/5)+.16*bell((dy-2-.49*dx)/3)*clamp(dx/14);
        lift+= (white?10:31)*bell((orbit-17)/5)*clamp((13-dx)/10);
        if(id==='deer'||id==='rabbit'||id==='squirrel'||id==='otter')
          lift+=22*bell((dy+20)/6)*bell((dx+4)/22);
        if(white)gain-=.19*bell((dy+1+.21*dx)/4)*bell((dx-11)/15);
        if(chestnut || id==='deer') {
          gain-=.1*bell((width-8)/15)*bell((y-168)/28);
          lift+=21*bell((width-23+.31*(y-194))/7)*bell((y-201)/26);
        }
      } else {
        gain-=.16*bell((orbit-12)/4);
      }
      // Darker fur at the temples and a narrow band of light at the chin.
      gain-=.09*clamp((side-60)/14);
      lift+=12*bell((y-224-.26*width)/8);
    } else continue;
    for(let i=0;i<3;i++)
      pixels[k+i]=min(255,max(0,gain*pixels[k+i]+lift*(1+.035*i)));
  }
  // Tapered brush marks break up the large flat areas. Use different
  // lengths for the fluff of the undercoat and the longer guard hairs.
  for(let j=0;j<4300;j++) {
    const face=j>=3000;
    const x=face?75+152*next():256*next();
    const y=face?150+93*next():144*next();
    const side=x<151?-1:1;
    let dx,dy;
    if(face) {
      dx=side*(.44+next()*.65);
      dy=.55*Math.tanh((y-171)/11)+.4*sin(x*.17)+.32*next();
    } else if(wool) {
      const a=6.28*next();
      dx=cos(a);dy=sin(a);
    } else {
      dx=goat?-.44+.19*sin(x*.25):-.94;
      dy=goat?.94:.34+.3*sin(.047*x+.023*y)+.18*next();
      if(id==='squirrel') {dx=sin(.026*y);dy=cos(.026*x)}
    }
    const size=(2+next()**2*(face?9:wool?4:goat?22:16));
    const shade=(next()<.5?-1:1)*(face?19:wool?9:15);
    for(let n=0;n<size;n++) {
      const px=Math.round(x+dx*n),py=Math.round(y+dy*n+.009*n*n);
      if(px<0||px>255||py<0||py>254||(face?(py<146||px<70||px>231):py>=144))continue;
      const amp=shade*(1-n/size);
      for(let c=0;c<3;c++){
        const k=(256*py+px)*3+c;
        pixels[k]=min(255,max(0,pixels[k]+amp));
      }
    }
  }
}
