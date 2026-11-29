const {chromium}=require(process.env.CHESS_PLAYWRIGHT_MODULE||'playwright');const fs=require('fs');
(async()=>{const b=await chromium.launch(process.env.CHESS_BROWSER_EXECUTABLE?{executablePath:process.env.CHESS_BROWSER_EXECUTABLE}:{});const p=await b.newPage();
const data='data:image/png;base64,'+fs.readFileSync(process.argv[2]||'docs/imagegen/ui/source-game-icons.png').toString('base64');
const out=await p.evaluate(async(src)=>{
 const img=new Image();img.src=src;await img.decode();const W=img.width,H=img.height;
 const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');x.drawImage(img,0,0);const d=x.getImageData(0,0,W,H).data;
 // icon centres in output order: battle, learn, playground, workshop, records, journey
 const centres=[[220,383],[622,385],[1038,380],[212,934],[625,912],[1036,932]];
 const lab=new Int32Array(W*H).fill(-1);const comps=[];
 for(let i=0;i<W*H;i++){if(lab[i]!==-1||d[i*4+3]<6)continue;const id=comps.length;let sx=0,sy=0,n=0;const st=[i];lab[i]=id;const px=[];
  while(st.length){const k=st.pop();px.push(k);const kx=k%W,ky=(k/W)|0;sx+=kx;sy+=ky;n++;
   for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const nx=kx+dx,ny=ky+dy;if(nx<0||ny<0||nx>=W||ny>=H)continue;const j=ny*W+nx;if(lab[j]===-1&&d[j*4+3]>=6){lab[j]=id;st.push(j);}}}
  comps.push({cx:sx/n,cy:sy/n,n,px});}
 const res=[];
 for(let t=0;t<6;t++){
  const mine=comps.filter(cm=>{let best=0,bd=1e9;centres.forEach(([a,b2],k)=>{const dd=(cm.cx-a)**2+(cm.cy-b2)**2;if(dd<bd){bd=dd;best=k;}});return best===t&&cm.n>40;});
  let minx=W,miny=H,maxx=0,maxy=0;for(const cm of mine)for(const k of cm.px){const kx=k%W,ky=(k/W)|0;if(kx<minx)minx=kx;if(kx>maxx)maxx=kx;if(ky<miny)miny=ky;if(ky>maxy)maxy=ky;}
  const w=maxx-minx+1,h=maxy-miny+1;const o=document.createElement('canvas');o.width=w;o.height=h;const ox=o.getContext('2d');const od=ox.createImageData(w,h);
  for(const cm of mine)for(const k of cm.px){const kx=k%W-minx,ky=((k/W)|0)-miny,q=(ky*w+kx)*4;for(let z=0;z<4;z++)od.data[q+z]=d[k*4+z];}
  ox.putImageData(od,0,0);
  const cell=document.createElement('canvas');cell.width=256;cell.height=256;const cx2=cell.getContext('2d');const s=232/Math.max(w,h);cx2.imageSmoothingQuality='high';cx2.drawImage(o,(256-w*s)/2,(256-h*s)/2,w*s,h*s);
  res.push(cell.toDataURL('image/png'));}
 return res;},data);
out.forEach((u,i)=>fs.mkdirSync(process.argv[3]||'/tmp/ui-icon-cells',{recursive:true});fs.writeFileSync(`${process.argv[3]||'/tmp/ui-icon-cells'}/${i}.png`,Buffer.from(u.split(',')[1],'base64')));await b.close();})();
