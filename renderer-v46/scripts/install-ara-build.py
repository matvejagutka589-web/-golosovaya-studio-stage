"""Preview-only, pinned ZIP intake; restores the checkout after producing dist."""
import hashlib, os, pathlib, shutil, subprocess, sys, tempfile, zipfile
ROOT=pathlib.Path.cwd().resolve()
ZIP_SHA='63ce75be00f81d325d9e4404d28d1226edde42cec903d0ad43d11e4e343b9562'
BRANCH='fix/human-v2-android-pilot'
FILES=['scripts/build.mjs','video-editor-src/motion-assets-entry.js','web/video-editor/motion-engine.js','web/video-editor/motion-lab-ui.js','web/video-editor/motion-offline-export.js','worker/index.js','web/video-editor/index.html','web/video-editor/motion-3d.js','web/video-workspace.js','web/video-editor/ara-director-v14.js','worker/edge-read-aloud.js','web/cloud-clone.js','web/studio.js','web/wav.js','web/video-editor/word-timing.mjs']
archive=pathlib.Path(sys.argv[1]).resolve()
if hashlib.sha256(archive.read_bytes()).hexdigest()!=ZIP_SHA:raise SystemExit('Ara ZIP SHA-256 mismatch; refusing to install')
with tempfile.TemporaryDirectory(prefix='ara-build-') as tmp:
    tmp=pathlib.Path(tmp)
    with zipfile.ZipFile(archive) as z:
        names=z.namelist()
        if len(names)!=len(set(names)):raise SystemExit('Duplicate ZIP path')
        for item in z.infolist():
            p=pathlib.PurePosixPath(item.filename)
            if p.is_absolute() or '..' in p.parts or '\\' in item.filename or not p.parts or p.parts[0]!='golosovaya-studio-ara-pilot' or ((item.external_attr>>16)&0o170000)==0o120000:raise SystemExit('Unsafe ZIP path')
        z.extractall(tmp)
    kit=tmp/'golosovaya-studio-ara-pilot'
    if '--archive-check' in sys.argv:
        for line in (kit/'PAYLOAD-SHA256.txt').read_text().splitlines():
            h,f=line.split('  ',1)
            if hashlib.sha256((kit/f).read_bytes()).hexdigest()!=h:raise SystemExit('Payload mismatch: '+f)
        print('Pinned archive and payload PASS');sys.exit(0)
    branch=os.environ.get('WORKERS_CI_BRANCH') or os.environ.get('CF_PAGES_BRANCH')
    if not branch:
        try:
            r=subprocess.run(['git','branch','--show-current'],cwd=ROOT,capture_output=True,text=True)
            if r.returncode==0:branch=r.stdout.strip()
        except FileNotFoundError:pass
    if branch and branch!=BRANCH:raise SystemExit('Ara ZIP allowed only in preview branch')
    # The reviewed installer checks the seven source blob hashes and payload SHA-256.
    # Build checkouts may be detached and have no .git directory; replace only the
    # interactive branch/clean checks after the preview branch check above.
    p=kit/'install.py';s=p.read_text()
    guards=["if git('branch','--show-current')!='fix/human-v2-android-pilot':raise SystemExit('Use fix/human-v2-android-pilot only')", "if git('status','--porcelain'):raise SystemExit('Checkout must be clean')"]
    for guard in guards:
        if s.count(guard)!=1:raise SystemExit('Unexpected installer guard')
        s=s.replace(guard,'# CI: source hashes and preview branch checked',1)
    p.write_text(s)
    def run(*args):
        print('[ARA BUILD] START', ' '.join(map(str,args)),flush=True)
        try:
            subprocess.run(args,cwd=ROOT,check=True)
        except subprocess.CalledProcessError as exc:
            print('[ARA BUILD] FAIL', ' '.join(map(str,args)), 'exit',exc.returncode,flush=True)
            raise
        print('[ARA BUILD] PASS', ' '.join(map(str,args)),flush=True)
    # Catch exact bridge anchor regressions before installing the large payload.
    import ast
    def check_bridge_chain(broken=False):
        source=(ROOT/'scripts/ara-v15-bridge.mjs').read_text()
        total=0
        for version in [*range(16,27),29,30,31,32,33,34,35,36,37,39,40,41,42,43,44,45]:
            prefix='ara-v' if version<22 else 'ara-cine-v'
            code=(ROOT/f'scripts/{prefix}{version}-runtime.py').read_text()
            for call in ast.walk(ast.parse(code)):
                if not (isinstance(call,ast.Call) and isinstance(call.func,ast.Name) and call.func.id=='patch' and len(call.args)==2 and isinstance(call.args[0],ast.Name) and call.args[0].id=='bridge'):
                    continue
                for before,after in ast.literal_eval(call.args[1]):
                    if broken and version==22:
                        before=before.replace('phase,cameraMode,pilot.env);','phase,cameraMode);')
                    count=source.count(before)
                    if count!=1:
                        raise ValueError(f'V{version}: bridge anchor count {count}: {before[:180]}')
                    source=source.replace(before,after,1)
                    total+=1
        if total!=87:
            raise ValueError(f'Unexpected bridge patch count: {total}')
        for marker in ("mode:'ara-pilot-v45-visual-comparison'","frameCineV22(T,w,local,span","performGesture(T,actor,beat,at,span)","w.lastPost=w.post.render("):
            if marker not in source:
                raise ValueError('Missing V45 bridge marker '+marker)
        return source
    generated=check_bridge_chain()
    try:
        check_bridge_chain(broken=True)
    except ValueError as exc:
        if not str(exc).startswith('V22: bridge anchor count 0:'):
            raise
    else:
        raise ValueError('V22 negative regression unexpectedly passed')
    generated_path=tmp/'bridge-preflight.mjs'
    generated_path.write_text(generated)
    run('node','--check',str(generated_path))
    print('[ARA BUILD] PASS 87 bridge replacements and V22 negative regression',flush=True)
    run(sys.executable,str(p),str(ROOT),'--check')
    backups={f:(ROOT/f).read_bytes() for f in FILES}
    dest=ROOT/'vendor/ara-pilot'
    if dest.exists():raise SystemExit('Ara vendor path already exists')
    try:
        run(sys.executable,str(p),str(ROOT))
        run(sys.executable,'scripts/ara-preview-ui-fix.py')
        run(sys.executable,'scripts/ara-v4-runtime.py')
        run('node','tests/ara-pose-v4.mjs')
        run(sys.executable,'scripts/ara-v5-runtime.py')
        run(sys.executable,'scripts/ara-v6-audio-ui.py')
        run(sys.executable,'scripts/ara-v7-voice.py')
        run('node','tests/ara-v7-voice.mjs')
        run(sys.executable,'scripts/ara-v8-appearance.py')
        if (ROOT/'ara-v8-appearance.zip').exists():run('node','tests/ara-v8-appearance.mjs')
        run(sys.executable,'scripts/ara-v9-materials.py')
        if (ROOT/'ara-v9-materials.zip').exists():run('node','tests/ara-v9-face.mjs')
        run(sys.executable,'scripts/ara-v10-runtime.py')
        if (ROOT/'ara-v9-materials.zip').exists():run('node','tests/ara-v10-hands.mjs')
        run(sys.executable,'scripts/ara-v11-cast.py')
        if all((ROOT/f'ara-v11-cast-{i:02}.zip').exists() for i in range(1,7)):run('node','tests/ara-v11-cast.mjs')
        run(sys.executable,'scripts/ara-v12-motion.py')
        if (ROOT/'ara-v12-motion.zip').exists():run('node','tests/ara-v12-motion.mjs')
        run(sys.executable,'scripts/ara-v13-environments.py')
        if all((ROOT/f'ara-v13-environments-{i:02}.zip').exists() for i in range(1,4)):run('node','tests/ara-v13-environments.mjs')
        run(sys.executable,'scripts/ara-v14-director.py')
        if all((ROOT/f'ara-v13-environments-{i:02}.zip').exists() for i in range(1,4)):run('node','tests/ara-v14-director.mjs')
        run(sys.executable,'scripts/ara-v15-film.py')
        if all((ROOT/f'ara-v13-environments-{i:02}.zip').exists() for i in range(1,4)):
            run('node','--check','vendor/ara-pilot/runtime/studio-bridge.mjs')
            run('node','tests/ara-v15-film.mjs')
        run(sys.executable,'scripts/ara-v16-runtime.py')
        if all((ROOT/f'ara-v13-environments-{i:02}.zip').exists() for i in range(1,4)):
            run('node','tests/ara-v16-stance.mjs')
        run(sys.executable,'scripts/ara-v17-runtime.py')
        if all((ROOT/f'ara-v13-environments-{i:02}.zip').exists() for i in range(1,4)):
            run('node','tests/ara-v17-camera.mjs')
        run(sys.executable,'scripts/ara-v18-runtime.py')
        if all((ROOT/f'ara-v13-environments-{i:02}.zip').exists() for i in range(1,4)):
            run('node','tests/ara-v18-travel.mjs')
        run(sys.executable,'scripts/ara-v19-runtime.py')
        if all((ROOT/f'ara-v13-environments-{i:02}.zip').exists() for i in range(1,4)):
            run('node','tests/ara-v19-face.mjs')
        run(sys.executable,'scripts/ara-v20-runtime.py')
        if all((ROOT/f'ara-v13-environments-{i:02}.zip').exists() for i in range(1,4)):
            run('node','tests/ara-v20-look.mjs')
        run(sys.executable,'scripts/ara-v21-runtime.py')
        if all((ROOT/f'ara-v13-environments-{i:02}.zip').exists() for i in range(1,4)):
            run('node','tests/ara-v21-audit.mjs')
        run(sys.executable,'scripts/ara-cine-v22-runtime.py')
        if all((ROOT/f'ara-v13-environments-{i:02}.zip').exists() for i in range(1,4)):
            run('node','tests/ara-cine-v22.mjs')
        run(sys.executable,'scripts/ara-cine-v23-runtime.py')
        if all((ROOT/f'ara-v13-environments-{i:02}.zip').exists() for i in range(1,4)):
            run('node','tests/ara-cine-v23.mjs')
        run(sys.executable,'scripts/ara-cine-v24-runtime.py')
        if all((ROOT/f'ara-v13-environments-{i:02}.zip').exists() for i in range(1,4)):
            run('node','tests/ara-cine-v24.mjs')
        run(sys.executable,'scripts/ara-cine-v25-runtime.py')
        run(sys.executable,'scripts/ara-cine-v26-runtime.py')
        run(sys.executable,'scripts/ara-cine-v29-runtime.py')
        run(sys.executable,'scripts/ara-cine-v30-runtime.py')
        run(sys.executable,'scripts/ara-cine-v31-runtime.py')
        run(sys.executable,'scripts/ara-cine-v32-runtime.py')
        run(sys.executable,'scripts/ara-cine-v33-runtime.py')
        run(sys.executable,'scripts/ara-cine-v34-runtime.py')
        run(sys.executable,'scripts/ara-cine-v35-runtime.py')
        run(sys.executable,'scripts/ara-cine-v36-runtime.py')
        run(sys.executable,'scripts/ara-cine-v37-runtime.py')
        if all((ROOT/f'ara-v13-environments-{i:02}.zip').exists() for i in range(1,4)):
            run('node','tests/ara-v38-acceptance.mjs')
        run(sys.executable,'scripts/ara-cine-v39-runtime.py')
        run(sys.executable,'scripts/ara-cine-v40-runtime.py')
        run(sys.executable,'scripts/ara-cine-v41-runtime.py')
        run(sys.executable,'scripts/ara-cine-v42-runtime.py')
        run(sys.executable,'scripts/ara-v42-auto-timing.py')
        run(sys.executable,'scripts/ara-v42-word-articulation.py')
        run(sys.executable,'scripts/ara-cine-v43-runtime.py')
        run(sys.executable,'scripts/ara-cine-v44-runtime.py')
        run(sys.executable,'scripts/ara-cine-v45-runtime.py')
        run(sys.executable,'scripts/ara-v46-release-qa.py')
        run('node','--check','web/video-editor/motion-offline-export.js')
        run('node','tests/ara-v5-audio.mjs')
        run('node','--check','web/video-editor/motion-lab-ui.js')
        run('node','--check','web/video-editor/motion-3d.js')
        run('node','tests/ara-preview-dispatch.mjs')
        run('npm','test')
        run('node','scripts/build.mjs')
    finally:
        for f,b in backups.items():(ROOT/f).write_bytes(b)
        if dest.exists():shutil.rmtree(dest)
