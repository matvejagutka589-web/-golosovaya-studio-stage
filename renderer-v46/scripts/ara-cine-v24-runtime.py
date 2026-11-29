"""Preview-only Recast offline bake, with explicit safe fallback if build dependency unavailable."""
from pathlib import Path
import hashlib,json,subprocess,tempfile
root=Path.cwd();vendor=root/'vendor/ara-pilot'
if not (vendor/'pilot/environments-v13/catalog.json').exists():raise SystemExit(0)
def patch(path,pairs):
 s=path.read_text()
 for a,b in pairs:
  if s.count(a)!=1:raise SystemExit('Cine V24 anchor mismatch: '+a[:120])
  s=s.replace(a,b,1)
 path.write_text(s)
route=vendor/'runtime/recast-v24-routes.mjs'
status=vendor/'pilot/recast-v24-status.json'
# Explicitly isolate build-only packages, pin all three exact versions, no package scripts.
with tempfile.TemporaryDirectory(prefix='ara-recast-') as tmp:
 p=Path(tmp);(p/'package.json').write_text('{"private":true,"type":"module"}')
 try:
  subprocess.run(['npm','install','--prefix',tmp,'--no-package-lock','--ignore-scripts','--no-audit','--no-fund','--fetch-retries=0','--fetch-timeout=20000','@recast-navigation/core@0.43.1','@recast-navigation/generators@0.43.1','@recast-navigation/wasm@0.43.1'],check=True,timeout=90)
  subprocess.run(['node','scripts/ara-cine-v24-bake.mjs',tmp],check=True,timeout=120)
  data=json.loads(route.read_text().removeprefix('export default ').rstrip().removesuffix(';'))
  status.write_text(json.dumps({'state':'PASS','backend':data['backend'],'stats':data['stats']}))
 except (subprocess.SubprocessError,OSError,ValueError,KeyError) as exc:
  print('Recast V24 BLOCKED; retaining V18 routes:',str(exc)[:240],flush=True)
  route.write_text('export default {"version":24,"backend":"fallback-v18","environments":{}};\n')
  status.write_text(json.dumps({'state':'BLOCKED','backend':'fallback-v18','reason':str(exc)[:240]}))
module=vendor/'runtime/path-v24.mjs';module.write_bytes((root/'scripts/ara-cine-v24-path.mjs').read_bytes())
travel=vendor/'runtime/travel-v18.mjs';travel.write_bytes((root/'scripts/ara-cine-v24-travel.mjs').read_bytes())
bridge=vendor/'runtime/studio-bridge.mjs'
patch(bridge,[("mode:'ara-pilot-v23-cine'","mode:'ara-pilot-v24-cine'")])
ui=root/'web/video-editor/motion-lab-ui.js'
patch(ui,[("ARA CINE V23 · процедурная актёрская пластика","ARA CINE V24 · навигация персонажей"),("url.searchParams.set('v','23');","url.searchParams.set('v','24');")])
s=ui.read_text().replace('ara-pilot-23','ara-pilot-24').replace('golosovaya-ara-v23-','golosovaya-ara-v24-').replace('ara-v23-qa-','ara-v24-qa-');ui.write_text(s)
html=root/'web/video-editor/index.html';html.write_text(html.read_text().replace('ara-pilot-23','ara-pilot-24'))
parent=root/'web/video-workspace.js';parent.write_text(parent.read_text().replace('araPilot=1&v=23','araPilot=1&v=24'))
export=root/'web/video-editor/motion-offline-export.js';patch(export,[("version:37,checkpointVersion","version:38,checkpointVersion")])
manifest=vendor/'PAYLOAD-SHA256.txt';changed={'runtime/travel-v18.mjs','runtime/studio-bridge.mjs'};rows=[];seen=set()
for line in manifest.read_text().splitlines():
 h,p=line.split('  payload/',1)
 if p in changed:h=hashlib.sha256((vendor/p).read_bytes()).hexdigest();seen.add(p)
 rows.append(h+'  payload/'+p)
if seen!=changed:raise SystemExit('Cine V24 runtime hashes missing')
for p in [module,route,status,*sorted((vendor/'pilot').glob('RECAST-*-LICENSE.txt'))]:
 rows.append(hashlib.sha256(p.read_bytes()).hexdigest()+'  payload/'+p.relative_to(vendor).as_posix())
manifest.write_text('\n'.join(rows)+'\n')
print('Cine V24 navigation status:',status.read_text())
