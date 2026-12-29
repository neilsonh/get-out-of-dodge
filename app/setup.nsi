Unicode true
SetCompressor lzma
SetCompressorDictSize 32
ManifestDPIAware true
RequestExecutionLevel user
!include LogicLib.nsh
!include x64.nsh

!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\${NAME}"
!define RUNTIME "https://aka.ms/vs/17/release/vc_redist.x64.exe"

Name "${NAME}"
Caption "${NAME}"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\${NAME}"
BrandingText " "
ShowInstDetails nevershow
ShowUninstDetails nevershow
AutoCloseWindow true
Page instfiles
UninstPage uninstConfirm
UninstPage instfiles

!macro Clear
  ${DoWhile} ${FileExists} "$INSTDIR\${NAME}.exe"
    ClearErrors
    Delete "$INSTDIR\${NAME}.exe"
    ${If} ${Errors}
      MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "Close ${NAME} first." /SD IDCANCEL IDRETRY +2
      Quit
    ${EndIf}
  ${Loop}
  RMDir /r "$INSTDIR"
!macroend

Section
  StrCpy $INSTDIR "$LOCALAPPDATA\Programs\${NAME}"
  !insertmacro Clear
  SetOutPath "$INSTDIR"
  ClearErrors
  File /r "${FROM}/*"
  ${If} ${Errors}
    MessageBox MB_OK|MB_ICONSTOP "${NAME} did not install." /SD IDOK
    Abort
  ${EndIf}
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  CreateShortcut "$DESKTOP\${NAME}.lnk" "$INSTDIR\${NAME}.exe"
  CreateShortcut "$SMPROGRAMS\${NAME}.lnk" "$INSTDIR\${NAME}.exe"
  WriteRegStr HKCU "${KEY}" "DisplayName" "${NAME}"
  WriteRegStr HKCU "${KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${KEY}" "DisplayIcon" "$INSTDIR\${NAME}.exe"
  WriteRegStr HKCU "${KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegDWORD HKCU "${KEY}" "EstimatedSize" ${SIZE}
  WriteRegDWORD HKCU "${KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${KEY}" "NoRepair" 1
  ${DisableX64FSRedirection}
  ${IfNot} ${FileExists} "$SYSDIR\msvcp140_atomic_wait.dll"
  ${OrIfNot} ${FileExists} "$SYSDIR\vcruntime140_threads.dll"
    ${EnableX64FSRedirection}
    MessageBox MB_YESNO|MB_ICONINFORMATION "${NAME} needs Microsoft's Visual C++ runtime. Download it from Microsoft now?" /SD IDNO IDNO +2
    ExecShell "open" "${RUNTIME}"
  ${EndIf}
  ${EnableX64FSRedirection}
SectionEnd

Function .onInstSuccess
  IfSilent +2
  Exec '"$INSTDIR\${NAME}.exe"'
FunctionEnd

Section Uninstall
  StrCpy $INSTDIR "$LOCALAPPDATA\Programs\${NAME}"
  !insertmacro Clear
  Delete "$DESKTOP\${NAME}.lnk"
  Delete "$SMPROGRAMS\${NAME}.lnk"
  DeleteRegKey HKCU "${KEY}"
SectionEnd
