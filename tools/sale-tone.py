from pathlib import Path
import math,struct,wave,sys
dest=Path(sys.argv[1]) if len(sys.argv)>1 else Path('android/app/src/main/res/raw/sg91_sale.wav')
dest.parent.mkdir(parents=True,exist_ok=True)
rate=24000
with wave.open(str(dest),'wb') as sound:
 sound.setparams((1,2,rate,0,'NONE','not compressed'))
 samples=[]
 for i in range(rate):
  v=0
  for onset,f in [(0,659.255),(.125,987.767),(.25,1318.51)]:
   t=i/rate-onset
   if t>0:v+=min(1,t/.008)*math.exp(-8*t)*math.sin(2*math.pi*f*t)
  samples.append(struct.pack('<h',int(12000*v)))
 sound.writeframes(b''.join(samples))

