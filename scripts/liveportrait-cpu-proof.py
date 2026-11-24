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
    driving=[]
    for i in range(24):
        capture.set(cv2.CAP_PROP_POS_MSEC,i*1000/12)
        ok,frame=capture.read()
        if not ok:break
        driving.append(crop(frame,detect=False))
    capture.release()
    if len(driving)!=24:raise RuntimeError('Expected 24 motion frames')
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
        for i,img in enumerate(driving):
            di=wrapper.get_kp_info(wrapper.prepare_source(img))
            rd=get_rotation_matrix(di['pitch'],di['yaw'],di['roll'])
            rotation=(rd @ r0.transpose(1,2)) @ rs
            exp=si['exp']+(di['exp']-first['exp'])
            scale=si['scale']*di['scale']/first['scale'].clamp_min(1e-6)
            translation=si['t']+di['t']-first['t']
            xd=scale[...,None]*(si['kp'] @ rotation+exp)
            xd[...,:2]+=translation[:,None,:2]
            xd=wrapper.stitching(xs,xd)
            result=wrapper.warp_decode(fs,xs,xd)
            generated=wrapper.parse_output(result['out'])[0]
            if not np.isfinite(generated).all():raise RuntimeError('Nonfinite generated frame')
            pixels=np.asarray(generated,dtype=np.uint8)
            hashes.append(hashlib.sha256(pixels.tobytes()).hexdigest())
            cv2.imwrite(str(out/f'frame-{i:03d}.png'),cv2.cvtColor(pixels,cv2.COLOR_RGB2BGR))
            print('CPU neural render',i+1,'/ 24',flush=True)
    if len(set(hashes))<12:raise RuntimeError('Model output lacks changing frames')
    video=out/'cpu-portrait-proof.mp4'
    subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-framerate','12','-i',str(out/'frame-%03d.png'),
                    '-vf','fps=24,scale=720:720,pad=720:1280:0:280:color=black,setsar=1',
                    '-c:v','libx264','-threads','2','-pix_fmt','yuv420p','-an','-movflags','+faststart',str(video)],check=True)
    report={'model':'LivePortrait','device':wrapper.device,'modelInferenceExecuted':True,'neuralFrames':24,'distinctNeuralFrames':len(set(hashes)),
            'elapsedSeconds':round(time.monotonic()-start,2),'sha256':hashlib.sha256(video.read_bytes()).hexdigest(),
            'researchOnly':True,'insightFaceUsed':False,'artisticallyReviewed':False,'fullBodyGeneration':False}
    (out/'report.json').write_text(json.dumps(report,indent=2),encoding='utf8')
    print(json.dumps(report),flush=True)
if __name__=='__main__':main()
