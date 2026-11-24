"""Research-only CPU proof; no InsightFace, paid API, or production installation.
Uses pre-existing official demo assets and a pinned LivePortrait repository.
Not a prompt-to-video or full-body animation system.
"""
import argparse, hashlib, json, math, os, subprocess, sys, time
from pathlib import Path

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('--repo',required=True)
    ap.add_argument('--output',required=True)
    ap.add_argument('--frames',type=int,choices=(8,24),default=24)
    ap.add_argument('--benchmark',action='store_true')
    ap.add_argument('--motion-window',choices=('first','auto'),default='first',help='Research only: select a continuous expressive two-second driver window')
    args=ap.parse_args()
    root=Path(args.repo).resolve()
    out=Path(args.output).resolve();out.mkdir(parents=True,exist_ok=True)
    sys.path.insert(0,str(root))
    import cv2
    import numpy as np
    import torch
    from src.config.inference_config import InferenceConfig
    from src.live_portrait_wrapper import LivePortraitWrapper
    from src.utils.camera import get_rotation_matrix
    torch.set_num_threads(2);torch.set_num_interop_threads(1)
    cv2.setNumThreads(1)
    config=InferenceConfig(flag_force_cpu=True,flag_use_half_precision=False,flag_do_torch_compile=False)
    wrapper=LivePortraitWrapper(config)
    assert wrapper.device=='cpu'
    # OpenCV's bundled cascade replaces InsightFace; demo only, no biometric identification.
    cascade=cv2.CascadeClassifier(cv2.data.haarcascades+'haarcascade_frontalface_default.xml')
    def crop(frame, detect=True):
        h,w=frame.shape[:2]
        faces=cascade.detectMultiScale(cv2.cvtColor(frame,cv2.COLOR_BGR2GRAY),1.1,4,minSize=(35,35)) if detect else []
        if len(faces):
            x,y,fw,fh=max(faces,key=lambda box:box[2]*box[3])
            side=min(w,h,max(1,int(max(fw,fh)*2.35)))
            cx=x+fw/2;cy=y+fh*.58
        else:
            side=min(w,h);cx=w/2;cy=h/2
        left=max(0,min(w-side,int(cx-side/2)));top=max(0,min(h-side,int(cy-side/2)))
        return cv2.cvtColor(cv2.resize(frame[top:top+side,left:left+side],(256,256)),cv2.COLOR_BGR2RGB)
    image=cv2.imread(str(root/'assets/examples/source/s0.jpg'))
    if image is None:raise RuntimeError('Official sample missing')
    source=crop(image)
    capture=cv2.VideoCapture(str(root/'assets/examples/driving/d0.mp4'))
    fps=capture.get(cv2.CAP_PROP_FPS)
    if not math.isfinite(fps) or fps<12:raise RuntimeError('Invalid example driving video')
    window_start=0.
    window_score=None
    if args.motion_window=='auto':
        # Cheap pilot scan at 4 Hz. No neural rendering or arbitrary identity matching.
        # Limit search to 12 seconds and score a continuous window, not disconnected poses.
        length=min(12.,capture.get(cv2.CAP_PROP_FRAME_COUNT)/fps)
        candidates=[]
        for j in range(int(length*4)):
            capture.set(cv2.CAP_PROP_POS_MSEC,j*250)
            ok,frame=capture.read()
            if not ok:break
            gray=cv2.resize(cv2.cvtColor(crop(frame,detect=False),cv2.COLOR_RGB2GRAY),(96,96))
            # Central face region, subtract global brightness change.
            candidates.append(gray[20:76,20:76].astype(np.float32))
        if len(candidates)>=8:
            scores=[]
            for i in range(1,len(candidates)):
                diff=candidates[i]-candidates[i-1]
                centered=diff-np.median(diff)
                scores.append(float(np.mean(np.abs(centered))))
            windows=[]
            for j in range(len(candidates)-7):
                changes=np.array(scores[j:j+7])
                # Prefer sustained moderate movement over a static face or a sudden edit.
                score=float(np.mean(np.clip(changes,0,12))+.5*np.median(changes)-2*np.sum(changes>25))
                windows.append(score)
            if windows:
                best=max(range(len(windows)),key=windows.__getitem__)
                window_start=best/4.
                window_score=round(windows[best],3)
        print('Driver window seconds:',window_start,'proxy score:',window_score,flush=True)
    driving=[]
    for i in range(args.frames):
        capture.set(cv2.CAP_PROP_POS_MSEC,window_start*1000+i*2000/args.frames)
        ok,frame=capture.read()
        if not ok:break
        driving.append(crop(frame,detect=False))
    capture.release()
    if len(driving)!=args.frames:raise RuntimeError('Missing motion frames')
    start=time.monotonic()
    cv2.imwrite(str(out/'source-crop.jpg'),cv2.cvtColor(source,cv2.COLOR_RGB2BGR))
    with torch.inference_mode():
        s=wrapper.prepare_source(source)
        si=wrapper.get_kp_info(s)
        rs=get_rotation_matrix(si['pitch'],si['yaw'],si['roll'])
        fs=wrapper.extract_feature_3d(s)
        xs=wrapper.transform_keypoint(si)
        first=wrapper.get_kp_info(wrapper.prepare_source(driving[0]))
        r0=get_rotation_matrix(first['pitch'],first['yaw'],first['roll'])
        hashes=[]
        timings={'motion':0.,'warp_decode':0.,'write':0.}
        poses=[]
        for i,img in enumerate(driving):
            pose_start=time.monotonic()
            di=wrapper.get_kp_info(wrapper.prepare_source(img))
            rd=get_rotation_matrix(di['pitch'],di['yaw'],di['roll'])
            rotation=(rd @ r0.transpose(1,2)) @ rs
            exp=si['exp']+(di['exp']-first['exp'])
            scale=si['scale']*di['scale']/first['scale'].clamp_min(1e-6)
            translation=si['t']+di['t']-first['t']
            xd=scale[...,None]*(si['kp'] @ rotation+exp)
            xd[...,:2]+=translation[:,None,:2]
            xd=wrapper.stitching(xs,xd)
            timings['motion']+=time.monotonic()-pose_start
            poses.append(xd)
            render_start=time.monotonic()
            result=wrapper.warp_decode(fs,xs,xd)
            if not torch.isfinite(result['out']).all():raise RuntimeError('Nonfinite generated tensor')
            generated=wrapper.parse_output(result['out'])[0]
            timings['warp_decode']+=time.monotonic()-render_start
            write_start=time.monotonic()
            pixels=np.asarray(generated,dtype=np.uint8)
            hashes.append(hashlib.sha256(pixels.tobytes()).hexdigest())
            cv2.imwrite(str(out/f'frame-{i:03d}.png'),cv2.cvtColor(pixels,cv2.COLOR_RGB2BGR))
            timings['write']+=time.monotonic()-write_start
            print('CPU neural render',i+1,'/',args.frames,flush=True)
        if args.benchmark:
            # Same source feature volume and exact poses: compare layout and
            # precision only, never count duplicated frames as faster inference.
            baseline=[]
            for i in range(args.frames):
                img=cv2.imread(str(out/f'frame-{i:03d}.png'))
                baseline.append(cv2.cvtColor(img,cv2.COLOR_BGR2RGB))
            cpu_flags=Path('/proc/cpuinfo').read_text(errors='ignore') if Path('/proc/cpuinfo').exists() else ''
            profiles=[('channels_last_fp32',False)]
            if any(flag in cpu_flags for flag in ('avx512_bf16','amx_bf16','avx_ne_convert')):
                profiles.append(('channels_last_bf16_decoder',True))
            wrapper.spade_generator.to(memory_format=torch.channels_last)
            comparisons=[]
            for name,bf16 in profiles:
                folder=out/name;folder.mkdir(exist_ok=True)
                started=time.monotonic();quality=[];elapsed=0.;unique=set()
                try:
                    for i,xd in enumerate(poses):
                        t=time.monotonic()
                        warped=wrapper.warping_module(fs,kp_source=xs,kp_driving=xd)
                        feature=warped['out'].contiguous(memory_format=torch.channels_last)
                        with torch.autocast('cpu',dtype=torch.bfloat16,enabled=bf16):
                            pred=wrapper.spade_generator(feature=feature)
                        if not torch.isfinite(pred).all():raise RuntimeError('Nonfinite optimized tensor')
                        pix=wrapper.parse_output(pred.float())[0]
                        elapsed+=time.monotonic()-t
                        mse=float(np.mean((pix.astype(np.float32)-baseline[i].astype(np.float32))**2))
                        quality.append(99. if mse==0 else 10*math.log10(255**2/mse))
                        unique.add(hashlib.sha256(pix.tobytes()).hexdigest())
                        if not cv2.imwrite(str(folder/f'frame-{i:03d}.png'),cv2.cvtColor(pix,cv2.COLOR_RGB2BGR)):
                            raise RuntimeError('Frame write failed')
                        print(name,i+1,'/',args.frames,flush=True)
                    record={'profile':name,'decodeSeconds':round(elapsed,3),
                       'baselineDecodeSeconds':round(timings['warp_decode'],3),
                       'speedup':round(timings['warp_decode']/max(elapsed,.001),3),
                       'meanPSNR':round(float(np.mean(quality)),2),'minPSNR':round(min(quality),2),
                       'distinctNeuralFrames':len(unique),'samePoses':True,
                       'candidate':min(quality)>=35 and len(unique)>=args.frames//2 and elapsed<timings['warp_decode']*.9}
                    comparisons.append(record)
                except Exception as e:
                    comparisons.append({'profile':name,'error':str(e)[:500],'candidate':False})
            (out/'benchmark.json').write_text(json.dumps({'frames':args.frames,
                'baselineStagesSeconds':{k:round(v,3) for k,v in timings.items()},
                'profiles':comparisons,'artisticQualityVerified':False},indent=2),encoding='utf8')
            print('CPU BENCHMARK',json.dumps(comparisons),flush=True)
    if len(set(hashes))<args.frames//2:raise RuntimeError('Model output lacks changing frames')
    video=out/'cpu-portrait-proof.mp4'
    subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-framerate',str(args.frames/2),'-i',str(out/'frame-%03d.png'),
                    '-vf','fps=24,scale=720:720,pad=720:1280:0:280:color=black,setsar=1',
                    '-c:v','libx264','-threads','2','-pix_fmt','yuv420p','-an','-movflags','+faststart',str(video)],check=True)
    report={'model':'LivePortrait','device':wrapper.device,'modelInferenceExecuted':True,'driverWindowSeconds':window_start,'driverWindowProxyScore':window_score,'neuralFrames':args.frames,'distinctNeuralFrames':len(set(hashes)),
            'elapsedSeconds':round(time.monotonic()-start,2),'baselineStagesSeconds':{k:round(v,3) for k,v in timings.items()},'sha256':hashlib.sha256(video.read_bytes()).hexdigest(),
            'researchOnly':True,'insightFaceUsed':False,'artisticallyReviewed':False,'fullBodyGeneration':False}
    (out/'report.json').write_text(json.dumps(report,indent=2),encoding='utf8')
    print(json.dumps(report),flush=True)
if __name__=='__main__':main()
