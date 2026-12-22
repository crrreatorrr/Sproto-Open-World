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
          value = (value-207)*1.22+203;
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
      } else if(cow&&x>=232&&y<233) {
        const shine = bell((y-174)/5)+.58*bell((y-210)/7);
        const edge=bell((x-238)/1.4)+bell((x-249)/1.3);
        value = 184+shine*93+23*cos(.29*y)-edge*65+wave*6;
      }
      pixels[k]=min(255,max(0,Math.round(value)));
    }
  }
}
