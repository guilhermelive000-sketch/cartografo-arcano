// Gera o instalador Windows (NSIS) a partir de release/win-unpacked, sem precisar de Wine.
// O desinstalador é criado pelo próprio instalador (WriteUninstaller) e apaga só os arquivos instalados.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
const VERSION = pkg.version;
const SRC = path.join(ROOT, "release", "win-unpacked");
const EXE = `${pkg.productName}.exe`;
const OUT = path.join(ROOT, "release", `Cartografo-Arcano-Setup-${VERSION}.exe`);

if (!fs.existsSync(path.join(SRC, EXE))) throw new Error(`Não achei ${EXE} em ${SRC}. Rode antes: npx electron-builder --win portable --x64`);

function findMakensis() {
  const cache = process.env.ELECTRON_BUILDER_CACHE || (process.platform === "win32" ? path.join(process.env.LOCALAPPDATA || "", "electron-builder", "Cache") : path.join(os.homedir(), ".cache", "electron-builder"));
  const base = fs.readdirSync(cache).filter((d) => d.startsWith("nsis-3"));
  for (const b of base) {
    for (const sub of fs.readdirSync(path.join(cache, b))) {
      const dir = path.join(cache, b, sub);
      if (!fs.statSync(dir).isDirectory()) continue;
      const bin = process.platform === "win32" ? path.join(dir, "Bin", "makensis.exe") : process.platform === "darwin" ? path.join(dir, "mac", "makensis") : path.join(dir, "linux", "makensis");
      if (fs.existsSync(bin)) return { bin, dir };
    }
  }
  throw new Error("makensis não encontrado no cache do electron-builder");
}

// lista de arquivos (para o desinstalador apagar só o que instalamos)
const files = [], dirs = [];
(function walk(d, rel = "") {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const r = rel ? `${rel}\\${e.name}` : e.name;
    if (e.isDirectory()) { dirs.push(r); walk(path.join(d, e.name), r); }
    else files.push(r);
  }
})(SRC);
dirs.sort((a, b) => b.split("\\").length - a.split("\\").length);

const q = (s) => s.replace(/\$/g, "$$$$");
const winSrc = SRC.replace(/\//g, process.platform === "win32" ? "\\" : "/");
const bmp = (n) => path.join(ROOT, "build", n);

const nsi = `Unicode true
ManifestDPIAware true
SetCompressor /SOLID lzma
SetCompressorDictSize 64
RequestExecutionLevel user

!define APPNAME "Cartógrafo Arcano"
!define EXENAME "${q(EXE)}"
!define UNINST "Desinstalar Cartógrafo Arcano.exe"
!define VERSION "${VERSION}"
!define COMPANY "Guilherme"
!define REGKEY "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\CartografoArcano"

Name "\${APPNAME}"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\\Programs\\Cartografo Arcano"
InstallDirRegKey HKCU "Software\\CartografoArcano" "InstallDir"
BrandingText "\${APPNAME} \${VERSION}"
ShowInstDetails nevershow
ShowUninstDetails nevershow

VIProductVersion "${VERSION}.0"
VIAddVersionKey /LANG=1046 "ProductName" "\${APPNAME}"
VIAddVersionKey /LANG=1046 "FileDescription" "Instalador do \${APPNAME}"
VIAddVersionKey /LANG=1046 "FileVersion" "\${VERSION}"
VIAddVersionKey /LANG=1046 "ProductVersion" "\${VERSION}"
VIAddVersionKey /LANG=1046 "CompanyName" "\${COMPANY}"
VIAddVersionKey /LANG=1046 "LegalCopyright" "© 2026 \${COMPANY}"

!include "MUI2.nsh"
!include "FileFunc.nsh"
!include "LogicLib.nsh"

!define MUI_ICON "${bmp("icon.ico")}"
!define MUI_UNICON "${bmp("icon.ico")}"
!define MUI_ABORTWARNING
!define MUI_WELCOMEFINISHPAGE_BITMAP "${bmp("installer-sidebar.bmp")}"
!define MUI_UNWELCOMEFINISHPAGE_BITMAP "${bmp("installer-sidebar.bmp")}"
!define MUI_HEADERIMAGE
!define MUI_HEADERIMAGE_RIGHT
!define MUI_HEADERIMAGE_BITMAP "${bmp("installer-header.bmp")}"
!define MUI_HEADERIMAGE_UNBITMAP "${bmp("installer-header.bmp")}"

!define MUI_WELCOMEPAGE_TITLE "Bem-vindo ao Cartógrafo Arcano"
!define MUI_WELCOMEPAGE_TEXT "Editor de mapas de RPG no estilo Dungeondraft, com IA para te ajudar a desenhar masmorras, cavernas, florestas e vilas.$\\r$\\n$\\r$\\nVersão \${VERSION}. Não precisa de permissão de administrador.$\\r$\\n$\\r$\\nClique em Avançar para continuar."
Var IsUpdate
Function .onInit
  StrCpy $IsUpdate 0
  \${GetParameters} $R0
  ClearErrors
  \${GetOptions} $R0 "/UPDATE" $R1
  \${IfNot} \${Errors}
    StrCpy $IsUpdate 1
  \${EndIf}
FunctionEnd
Function SkipIfUpdate
  \${If} $IsUpdate == 1
    Abort
  \${EndIf}
FunctionEnd

!define MUI_PAGE_CUSTOMFUNCTION_PRE SkipIfUpdate
!insertmacro MUI_PAGE_WELCOME
!define MUI_PAGE_CUSTOMFUNCTION_PRE SkipIfUpdate
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!define MUI_PAGE_CUSTOMFUNCTION_PRE SkipIfUpdate
!define MUI_FINISHPAGE_RUN "$INSTDIR\\\${EXENAME}"
!define MUI_FINISHPAGE_RUN_TEXT "Abrir o Cartógrafo Arcano agora"
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "PortugueseBR"

!macro CHECK_RUNNING
  \${If} \${FileExists} "$INSTDIR\\\${EXENAME}"
    StrCpy $R9 0
    retry_running:
    ClearErrors
    FileOpen $0 "$INSTDIR\\\${EXENAME}" a
    \${If} \${Errors}
      ; espera um pouco (o app pode estar fechando para atualizar)
      IntOp $R9 $R9 + 1
      \${If} $R9 < 20
        Sleep 500
        Goto retry_running
      \${EndIf}
      \${If} \${Silent}
        Abort
      \${EndIf}
      StrCpy $R9 0
      MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "O Cartógrafo Arcano está aberto.$\\r$\\nSalve seus mapas, feche o programa e clique em Repetir." IDRETRY retry_running
      Abort
    \${EndIf}
    FileClose $0
  \${EndIf}
!macroend

Section "Instalar"
  !insertmacro CHECK_RUNNING
  SetOutPath "$INSTDIR"
  Delete "$INSTDIR\\resources\\app.asar"
  File /r "${winSrc}/*"
  WriteUninstaller "$INSTDIR\\\${UNINST}"

  CreateShortCut "$SMPROGRAMS\\\${APPNAME}.lnk" "$INSTDIR\\\${EXENAME}" "" "$INSTDIR\\\${EXENAME}" 0
  CreateShortCut "$DESKTOP\\\${APPNAME}.lnk" "$INSTDIR\\\${EXENAME}" "" "$INSTDIR\\\${EXENAME}" 0

  ; arquivos .cartografo abrem no app
  WriteRegStr HKCU "Software\\Classes\\.cartografo" "" "CartografoArcano.Mapa"
  WriteRegStr HKCU "Software\\Classes\\CartografoArcano.Mapa" "" "Mapa do Cartógrafo Arcano"
  WriteRegStr HKCU "Software\\Classes\\CartografoArcano.Mapa\\DefaultIcon" "" "$INSTDIR\\\${EXENAME},0"
  WriteRegStr HKCU "Software\\Classes\\CartografoArcano.Mapa\\shell\\open\\command" "" '"$INSTDIR\\\${EXENAME}" "%1"'
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'

  ; aparece em Configurações → Aplicativos
  WriteRegStr HKCU "\${REGKEY}" "DisplayName" "\${APPNAME}"
  WriteRegStr HKCU "\${REGKEY}" "DisplayVersion" "\${VERSION}"
  WriteRegStr HKCU "\${REGKEY}" "Publisher" "\${COMPANY}"
  WriteRegStr HKCU "\${REGKEY}" "DisplayIcon" "$INSTDIR\\\${EXENAME}"
  WriteRegStr HKCU "\${REGKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "\${REGKEY}" "UninstallString" '"$INSTDIR\\\${UNINST}"'
  WriteRegStr HKCU "\${REGKEY}" "QuietUninstallString" '"$INSTDIR\\\${UNINST}" /S'
  WriteRegDWORD HKCU "\${REGKEY}" "NoModify" 1
  WriteRegDWORD HKCU "\${REGKEY}" "NoRepair" 1
  \${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  IntFmt $0 "0x%08X" $0
  WriteRegDWORD HKCU "\${REGKEY}" "EstimatedSize" "$0"
  WriteRegStr HKCU "Software\\CartografoArcano" "InstallDir" "$INSTDIR"
  \${If} $IsUpdate == 1
    SetAutoClose true
    Exec '"$INSTDIR\\\${EXENAME}"'
  \${EndIf}
SectionEnd

Section "Uninstall"
  !insertmacro CHECK_RUNNING
  Delete "$SMPROGRAMS\\\${APPNAME}.lnk"
  Delete "$DESKTOP\\\${APPNAME}.lnk"
${files.map((f) => `  Delete "$INSTDIR\\${q(f)}"`).join("\n")}
${dirs.map((d) => `  RMDir "$INSTDIR\\${q(d)}"`).join("\n")}
  Delete "$INSTDIR\\\${UNINST}"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "\${REGKEY}"
  DeleteRegKey HKCU "Software\\CartografoArcano"
  ReadRegStr $0 HKCU "Software\\Classes\\.cartografo" ""
  \${If} $0 == "CartografoArcano.Mapa"
    DeleteRegKey HKCU "Software\\Classes\\.cartografo"
  \${EndIf}
  DeleteRegKey HKCU "Software\\Classes\\CartografoArcano.Mapa"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
  ; seus mapas e configurações (pasta AppData\\Roaming\\Cartógrafo Arcano) são mantidos
SectionEnd
`;

const script = path.join(ROOT, "release", "installer.generated.nsi");
fs.writeFileSync(script, "\uFEFF" + nsi, "utf8");
const { bin, dir } = findMakensis();
console.log(`• ${files.length} arquivos, ${dirs.length} pastas → ${path.basename(OUT)}`);
const env = { ...process.env, NSISDIR: dir, LANG: "C.UTF-8", LC_ALL: "C.UTF-8" };
execFileSync(bin, ["-V2", "-INPUTCHARSET", "UTF8", script], { stdio: "inherit", env });
const mb = (fs.statSync(OUT).size / 1048576).toFixed(1);
console.log(`• instalador pronto: ${OUT} (${mb} MB)`);
