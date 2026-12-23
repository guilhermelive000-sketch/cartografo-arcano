// Embute ícone e informações de versão no .exe (sem precisar do rcedit/wine).
const path = require("path");
const fs = require("fs");

exports.default = async function afterPack(ctx) {
  if (ctx.electronPlatformName !== "win32") return;
  const ResEdit = await import("resedit");
  const { NtExecutable, NtExecutableResource, Resource, Data } = ResEdit;
  const exeName = `${ctx.packager.appInfo.productFilename}.exe`;
  const exePath = path.join(ctx.appOutDir, exeName);
  const ver = ctx.packager.appInfo.version;
  const data = fs.readFileSync(exePath);
  const exe = NtExecutable.from(data, { ignoreCert: true });
  const res = NtExecutableResource.from(exe);
  const iconFile = Data.IconFile.from(fs.readFileSync(path.join(__dirname, "build", "icon.ico")));
  const groups = Resource.IconGroupEntry.fromEntries(res.entries);
  const groupId = groups.length ? groups[0].id : 1;
  const lang = groups.length ? groups[0].lang : 1033;
  Resource.IconGroupEntry.replaceIconsForResource(res.entries, groupId, lang, iconFile.icons.map((i) => i.data));
  const vis = Resource.VersionInfo.fromEntries(res.entries);
  const vi = vis.length ? vis[0] : Resource.VersionInfo.createEmpty();
  const [a, b, c] = ver.split(".").map((n) => parseInt(n, 10) || 0);
  vi.setFileVersion(a, b, c, 0, 1033);
  vi.setProductVersion(a, b, c, 0, 1033);
  const strings = {
    FileDescription: "Cartógrafo Arcano",
    ProductName: "Cartógrafo Arcano",
    CompanyName: "Guilherme",
    LegalCopyright: `© ${new Date().getFullYear()} Guilherme`,
    OriginalFilename: exeName,
    InternalName: "CartografoArcano",
    FileVersion: ver,
    ProductVersion: ver,
  };
  const langs = vi.getAllLanguagesForStringValues();
  const targets = langs.length ? langs : [{ lang: 1033, codepage: 1200 }];
  for (const l of targets) vi.setStringValues(l, strings);
  vi.outputToResourceEntries(res.entries);
  res.outputResource(exe);
  fs.writeFileSync(exePath, Buffer.from(exe.generate()));
  console.log(`  • ícone e versão embutidos em ${exeName}`);
};
