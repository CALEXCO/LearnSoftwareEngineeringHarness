// Creates learn-se-harness.vsix, a zip with the extension and two files that describe it.
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const p = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const target = path.join(root, `${p.name}.vsix`);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vsix-'));
try {
  for (const f of ['package.json', 'README.md', 'out', 'languages', 'hidden-tests', 'prompts']) {
    fs.cpSync(path.join(root, f), path.join(tmp, 'extension', f), {
      recursive: true, filter: (r) => !r.endsWith('.map') && r !== path.join(root, 'out', 'test') && !/__pycache__|\.DS_Store/.test(r),
    });
  }
  fs.writeFileSync(path.join(tmp, '[Content_Types].xml'), `<?xml version="1.0" encoding="utf-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="json" ContentType="application/json"/><Default Extension="vsixmanifest" ContentType="text/xml"/></Types>
`);
  fs.writeFileSync(path.join(tmp, 'extension.vsixmanifest'), `<?xml version="1.0" encoding="utf-8"?>
<PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011">
  <Metadata>
    <Identity Language="en-US" Id="${p.name}" Version="${p.version}" Publisher="${p.publisher}"/>
    <DisplayName>${p.displayName}</DisplayName>
    <Description xml:space="preserve">${p.description}</Description>
    <Properties><Property Id="Microsoft.VisualStudio.Code.Engine" Value="${p.engines.vscode}"/></Properties>
  </Metadata>
  <Installation><InstallationTarget Id="Microsoft.VisualStudio.Code"/></Installation>
  <Dependencies/>
  <Assets><Asset Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json" Addressable="true"/></Assets>
</PackageManifest>
`);
  fs.rmSync(target, { force: true });
  execFileSync('zip', ['-qr', target, '.'], { cwd: tmp });
  console.log(`Created ${path.basename(target)}`);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
