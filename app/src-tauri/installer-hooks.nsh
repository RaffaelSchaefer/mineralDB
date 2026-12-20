; Beim ersten Update unter neuem Produktnamen findet NSIS keinen bisherigen
; Programmeintrag. Im Update-Modus legt Tauri dann keine Verknüpfungen an.
!macro NSIS_HOOK_POSTINSTALL
  ${If} $UpdateMode = 1
  ${AndIf} $OldMainBinaryName == ""
    StrCpy $UpdateMode 0
    Call CreateOrUpdateStartMenuShortcut
    ${If} ${FileExists} "$DESKTOP\Mineraliensammlung.lnk"
      Call CreateOrUpdateDesktopShortcut
    ${EndIf}
    StrCpy $UpdateMode 1
  ${EndIf}
!macroend
