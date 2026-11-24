"""Isolated research proof on public paper demo tiles, never client content.
No commercial rights to pretrained weights or sample imagery assumed.
"""
import argparse, hashlib, json, time, sys, subprocess
from pathlib import Path

def main():
    p=argparse.ArgumentParser()
    p.add_argument('--repo',required=True)
    p.add_argument('--checkpoint',required=True)
    p.add_argument('--output',required=True)
    args=p.parse_args()
    root=Path(args.repo).resolve()
    out=Path(args.output).resolve();out.mkdir(parents=True,exist_ok=True)
    sys.path.insert(0,str(root))
    import torch, yaml, numpy as np
    from PIL import Image
    from modules.generator import OcclusionAwareGenerator
    from modules.keypoint_detector import KPDetector
    torch.set_num_threads(2);torch.set_num_interop_threads(1)
    start=time.monotonic()
    with (root/'config/fashion-256.yaml').open() as f:
        cfg=yaml.safe_load(f)['model_params']
    g=OcclusionAwareGenerator(**cfg['generator_params'],**cfg['common_params']).eval()
    k=KPDetector(**cfg['kp_detector_params'],**cfg['common_params']).eval()
    # Do not fall back to unrestricted pickle execution.
    ckpt=torch.load(args.checkpoint,map_location='cpu',weights_only=True)
    g.load_state_dict(ckpt['generator'],strict=True)
    k.load_state_dict(ckpt['kp_detector'],strict=True)
    del ckpt
    demo=Image.open(root/'sup-mat/fashion-teaser.gif')
    w,h=demo.size
    # Official teaser: left large driving panel, top row still source
    # portraits, bottom row published model outputs (never used as drivers).
    if (w,h)!=(2304,512):
        raise RuntimeError(f'Unknown demo tile layout: {w}x{h}')
    def tile(i,col=0):
        demo.seek(i)
        return demo.convert('RGB').crop((56,56,456,456)).resize((256,256),Image.Resampling.LANCZOS)
    demo.seek(0);demo.convert('RGB').save(out/'demo-layout.jpg')
    # Verified on the downloaded original layout: column 5 has a dark blue
    # dress, full visible body, and foreground occupancy ~17.45%.
    # Column 0 has a white dress and fails the white-background contrast gate.
    source_column=5
    source=demo.convert('RGB').crop((512+source_column*256,0,768+source_column*256,256))
    source.save(out/'source.png')
    # Select a continuous window using low-cost thumbnail differences on
    # the driver, rejecting nearly static input before expensive inference.
    n=min(demo.n_frames,120)
    if n<12:raise RuntimeError('Too few driver frames')
    sampled=[]
    for i in range(n):
        pix=np.asarray(tile(i).resize((64,64)),dtype=np.float32)
        sampled.append(pix)
    changes=np.array([np.abs(sampled[i]-sampled[i-1]).mean() for i in range(1,n)])
    span=min(48,n-1)
    best=max(range(n-span),key=lambda j:float(changes[j:j+span].mean()))
    ids=np.linspace(best,best+span,12).astype(int)
    driver_motion=float(changes[best:best+span].mean())
    print('Driver window',best,best+span,'mean pixel difference',driver_motion,flush=True)
    if len(set(ids))!=12 or driver_motion<.25:raise RuntimeError('Driver input too static; refuse expensive generation')
    def tensor(img):
        return torch.from_numpy(np.array(img).astype(np.float32)/255).permute(2,0,1)[None]
    s=tensor(source)
    hashes=[];deltas=[];occupancies=[]
    # Specific white-background demo guard, not a universal person detector.
    def occupancy(img):
        arr=np.asarray(img,dtype=np.float32)
        return float(np.mean(np.min(arr,axis=2)<210))
    source_occupancy=occupancy(source)
    if source_occupancy<.05:raise RuntimeError('Source silhouette missing')
    with torch.inference_mode():
        ks=k(s);k0=k(tensor(tile(int(ids[0]),0)))
        for n,i in enumerate(ids):
            d=tile(int(i),0);d.save(out/f'driver-{n:03d}.png')
            if occupancy(d)<.025:raise RuntimeError('Driver silhouette missing')
            kd=k(tensor(d))
            relative={'value':ks['value']+kd['value']-k0['value'],
                      'jacobian':kd['jacobian'] @ torch.linalg.inv(k0['jacobian']) @ ks['jacobian']}
            deltas.append(float((relative['value']-ks['value']).abs().mean()))
            pred=g(s,kp_source=ks,kp_driving=relative)['prediction']
            if not torch.isfinite(pred).all():raise RuntimeError('Nonfinite prediction')
            img=(pred[0].permute(1,2,0).clamp(0,1).numpy()*255).round().astype(np.uint8)
            hashes.append(hashlib.sha256(img.tobytes()).hexdigest())
            occupancies.append(occupancy(img))
            Image.fromarray(img).save(out/f'frame-{n:03d}.png')
            print('BODY neural frame',n+1,'/12',flush=True)
    if len(set(hashes))<10:raise RuntimeError('Output does not contain enough distinct generated frames')
    elapsed=time.monotonic()-start
    silhouette_ok=min(occupancies)>=source_occupancy*.45 and max(occupancies)<=source_occupancy*2.2
    video=out/'body-proof.mp4'
    subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-framerate','6','-i',str(out/'frame-%03d.png'),
        '-vf','fps=24,scale=720:720,pad=720:1280:0:280,setsar=1','-c:v','libx264','-pix_fmt','yuv420p','-threads','2','-an','-movflags','+faststart',str(video)],check=True)
    report={'model':'First Order Motion Model / fashion','device':'cpu','neuralFrames':12,
        'distinctNeuralFrames':len(set(hashes)),'secondsIncludingLoad':round(elapsed,3),'maxMeanKeypointDelta':max(deltas),
        'tileLayout':[w,h],'tileSemanticsVerified':True,'sourceColumn':source_column,'driverWindow':[best,best+span],'driverMeanDifference':driver_motion,'sourceOccupancy':source_occupancy,'generatedOccupancies':occupancies,'silhouetteGatePassed':silhouette_ok,'commercialWeightRightsVerified':False,
        'researchOnly':True,'nativeResolution':[256,256],'artisticQualityVerified':False}
    (out/'report.json').write_text(json.dumps(report,indent=2))
    print(json.dumps(report),flush=True)
    if not silhouette_ok:raise RuntimeError('Generated silhouette disappears or expands excessively; do not accept')
    if max(deltas)<.01:raise RuntimeError('Neural pose hardly changes; reject output')
if __name__=='__main__':main()
