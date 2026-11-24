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
    if w<512 or h<256 or w%256 or h%256:
        raise RuntimeError(f'Unknown demo tile layout: {w}x{h}; refusing to guess crops')
    def tile(i,col):
        demo.seek(i)
        return demo.convert('RGB').crop((col*256,0,(col+1)*256,256))
    # Research proof: assume first two 256px tiles are source/driver.
    # Save the complete first frame for independent visual verification.
    demo.seek(0);demo.convert('RGB').save(out/'demo-layout.jpg')
    source=tile(0,0);source.save(out/'source.png')
    ids=np.linspace(0,min(demo.n_frames-1,48),12).astype(int)
    if len(set(ids))!=12:raise RuntimeError('Too few driver frames')
    def tensor(img):
        return torch.from_numpy(np.array(img).astype(np.float32)/255).permute(2,0,1)[None]
    s=tensor(source)
    hashes=[];deltas=[]
    with torch.inference_mode():
        ks=k(s);k0=k(tensor(tile(int(ids[0]),1)))
        for n,i in enumerate(ids):
            d=tile(int(i),1);d.save(out/f'driver-{n:03d}.png')
            kd=k(tensor(d))
            relative={'value':ks['value']+kd['value']-k0['value'],
                      'jacobian':kd['jacobian'] @ torch.linalg.inv(k0['jacobian']) @ ks['jacobian']}
            deltas.append(float((relative['value']-ks['value']).abs().mean()))
            pred=g(s,kp_source=ks,kp_driving=relative)['prediction']
            if not torch.isfinite(pred).all():raise RuntimeError('Nonfinite prediction')
            img=(pred[0].permute(1,2,0).clamp(0,1).numpy()*255).round().astype(np.uint8)
            hashes.append(hashlib.sha256(img.tobytes()).hexdigest())
            Image.fromarray(img).save(out/f'frame-{n:03d}.png')
            print('BODY neural frame',n+1,'/12',flush=True)
    if len(set(hashes))<10:raise RuntimeError('Output does not contain enough distinct generated frames')
    elapsed=time.monotonic()-start
    video=out/'body-proof.mp4'
    subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-framerate','6','-i',str(out/'frame-%03d.png'),
        '-vf','fps=24,scale=720:720,pad=720:1280:0:280,setsar=1','-c:v','libx264','-pix_fmt','yuv420p','-threads','2','-an','-movflags','+faststart',str(video)],check=True)
    report={'model':'First Order Motion Model / fashion','device':'cpu','neuralFrames':12,
        'distinctNeuralFrames':len(set(hashes)),'secondsIncludingLoad':round(elapsed,3),'maxMeanKeypointDelta':max(deltas),
        'tileLayout':[w,h],'tileSemanticsVerified':False,'commercialWeightRightsVerified':False,
        'researchOnly':True,'nativeResolution':[256,256],'artisticQualityVerified':False}
    (out/'report.json').write_text(json.dumps(report,indent=2))
    print(json.dumps(report),flush=True)
if __name__=='__main__':main()
