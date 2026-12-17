// Insert an uncompressed UTF-8 iTXt chunk immediately before IEND.
export async function creditPNG(blob,plate) {
  if(!plate.source)return blob;
  const title=plate.workTitle ? plate.workTitle+' ('+plate.original+')' : plate.original;
  const text=title+' by '+plate.creator+'. '+plate.source+
    ' · Photograph and reflected pattern: '+plate.terms+' '+plate.licence+
    ' · Resized, cropped, rotated and reflected in Kaleidoscope by David Peter Wallis Freeborn.'+
    (plate.id==='bismuth' ? ' The photographer increased the colour saturation.' : '');
  const body=new TextEncoder().encode('iTXtDescription\0\0\0\0\0'+text);
  const chunk=new Uint8Array(body.length+8), fields=new DataView(chunk.buffer);
  fields.setUint32(0,body.length-4);
  chunk.set(body,4);
  let crc=0xffffffff;
  for(const b of body){
    crc^=b;
    for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
  }
  fields.setUint32(body.length+4,~crc);
  return new Blob([blob.slice(0,-12),chunk,blob.slice(-12)],{type:'image/png'});
}
