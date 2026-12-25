Unicode True
Name "陆战棋"
OutFile "target/windows/Junqi-Setup-x64.exe"
InstallDir "$LOCALAPPDATA\Programs\Junqi"
RequestExecutionLevel user
SetCompressor /SOLID lzma
Icon "target/windows/Junqi.ico"
UninstallIcon "target/windows/Junqi.ico"
!define REGKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Junqi"
!include "MUI2.nsh"
!include "x64.nsh"
!define MUI_FINISHPAGE_RUN "$INSTDIR\Junqi.exe"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "SimpChinese"

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_OK "请在 64 位 Windows 系统安装。"
    Abort
  ${EndIf}
FunctionEnd

Section
  SetOutPath "$INSTDIR"
  File /r "target/windows/Junqi/*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$SMPROGRAMS\陆战棋.lnk" "$INSTDIR\Junqi.exe"
  CreateShortcut "$DESKTOP\陆战棋.lnk" "$INSTDIR\Junqi.exe"
  WriteRegStr HKCU "${REGKEY}" "DisplayName" "陆战棋"
  WriteRegStr HKCU "${REGKEY}" "DisplayVersion" "1.0.0"
  WriteRegStr HKCU "${REGKEY}" "DisplayIcon" "$INSTDIR\Junqi.exe"
  WriteRegStr HKCU "${REGKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
SectionEnd

Section "Uninstall"
  Delete "$SMPROGRAMS\陆战棋.lnk"
  Delete "$DESKTOP\陆战棋.lnk"
  Delete "$INSTDIR\Junqi.exe"
  Delete "$INSTDIR\Microsoft.Web.WebView2.Core.dll"
  Delete "$INSTDIR\Microsoft.Web.WebView2.WinForms.dll"
  Delete "$INSTDIR\WebView2Loader.dll"
  Delete "$INSTDIR\WebView2-LICENSE.txt"
  RMDir /r "$INSTDIR\web"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "${REGKEY}"
SectionEnd
