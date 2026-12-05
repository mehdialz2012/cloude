/* electron-builder afterPack hook: puts the app icon and version details into the Windows .exe.
   electron-builder does this with rcedit, which needs Wine when building on Linux; resedit is pure JavaScript. */
const fs = require('fs');
const path = require('path');

exports.default = async function afterPack(ctx) {
  if (ctx.electronPlatformName !== 'win32') return;
  const { load } = require('resedit/cjs');
  const RE = await load();
  const info = ctx.packager.appInfo;
  const exe = path.join(ctx.appOutDir, info.productFilename + '.exe');
  const file = fs.existsSync(exe) ? exe : path.join(ctx.appOutDir, ctx.packager.platformSpecificBuildOptions.executableName + '.exe');

  const image = RE.NtExecutable.from(fs.readFileSync(file), { ignoreCert: true });
  const res = RE.NtExecutableResource.from(image);

  // Replace the Electron icon with ours.
  const icon = RE.Data.IconFile.from(fs.readFileSync(path.join(__dirname, '..', 'build', 'icon.ico')));
  const groups = RE.Resource.IconGroupEntry.fromEntries(res.entries);
  const id = groups.length ? groups[0].id : 1, lang = groups.length ? groups[0].lang : 1033;
  RE.Resource.IconGroupEntry.replaceIconsForResource(res.entries, id, lang, icon.icons.map(i => i.data));

  // File properties shown by Windows.
  const vi = RE.Resource.VersionInfo.fromEntries(res.entries)[0] || RE.Resource.VersionInfo.createEmpty();
  const [a, b, c] = info.version.split('.').map(Number);
  vi.setFileVersion(a, b, c, 0, 1033);
  vi.setProductVersion(a, b, c, 0, 1033);
  vi.setStringValues({ lang: 1033, codepage: 1200 }, {
    FileDescription: 'Zar Alizadeh gold shop',
    ProductName: 'Zar Alizadeh',
    CompanyName: 'Alizadeh Gold',
    OriginalFilename: path.basename(file),
    InternalName: 'ZarAlizadeh',
    LegalCopyright: '',
    FileVersion: info.version,
    ProductVersion: info.version
  });
  vi.outputToResourceEntries(res.entries);

  res.outputResource(image);
  fs.writeFileSync(file, Buffer.from(image.generate()));
  console.log('  • icon and version set on', path.basename(file));
};
