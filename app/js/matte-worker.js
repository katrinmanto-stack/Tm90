import {removeBg} from './matting.js';
self.onmessage=({data:{pixels,w,h}})=>{
 const out=removeBg(pixels,w,h).data;
 self.postMessage(out,[out.buffer]);
};
