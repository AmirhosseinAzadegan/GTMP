; GTMP dark-glass NSIS chrome (MUI2 + SetCtlColors)
!define MUI_BGCOLOR 05070E
!define MUI_TEXTCOLOR F5E6C8
!define MUI_INSTFILESPAGE_COLORS "FFD86B 05070E"
!define MUI_INSTFILESPAGE_PROGRESSBAR colored
!define MUI_WELCOMEPAGE_TITLE "GTMP"
!define MUI_WELCOMEPAGE_TITLE_3LINES
!define MUI_WELCOMEPAGE_TEXT "Launcher for GT. Dark glass install.\r\n\r\nNo Steam. Direct connect. StarkGuard on."
!define MUI_FINISHPAGE_TITLE "You're in"
!define MUI_FINISHPAGE_TEXT "GTMP is installed. Launch GT from the desktop shortcut."
!define MUI_FINISHPAGE_RUN_TEXT "Open GT now"
!define MUI_FINISHPAGE_NOREBOOTSUPPORT
BrandingText "GT • GTMP  —  gtmp.ir"

!macro customWelcomePage
  !define MUI_PAGE_CUSTOMFUNCTION_SHOW GtmpDarkWelcome
  !insertmacro MUI_PAGE_WELCOME
!macroend

Function GtmpPaint
  SetCtlColors $HWNDPARENT F5E6C8 05070E
  Push $0
  Push $1
  FindWindow $0 "#32770" "" $HWNDPARENT
  SetCtlColors $0 F5E6C8 05070E
  GetDlgItem $1 $0 1006
  SetCtlColors $1 FFD86B 05070E
  GetDlgItem $1 $0 1037
  SetCtlColors $1 FFD86B 05070E
  GetDlgItem $1 $0 1038
  SetCtlColors $1 E8E4D9 05070E
  GetDlgItem $1 $0 1044
  SetCtlColors $1 E8E4D9 0B0F1E
  GetDlgItem $1 $0 1019
  SetCtlColors $1 FFD86B 05070E
  GetDlgItem $1 $HWNDPARENT 1028
  SetCtlColors $1 8A8478 05070E
  GetDlgItem $1 $HWNDPARENT 1256
  SetCtlColors $1 8A8478 05070E
  GetDlgItem $1 $HWNDPARENT 1034
  SetCtlColors $1 F5E6C8 05070E
  GetDlgItem $1 $HWNDPARENT 1035
  SetCtlColors $1 F5E6C8 05070E
  GetDlgItem $1 $HWNDPARENT 1036
  SetCtlColors $1 F5E6C8 05070E
  GetDlgItem $1 $HWNDPARENT 1037
  SetCtlColors $1 FFD86B 05070E
  GetDlgItem $1 $HWNDPARENT 1038
  SetCtlColors $1 E8E4D9 05070E
  GetDlgItem $1 $HWNDPARENT 1039
  SetCtlColors $1 E8E4D9 05070E
  GetDlgItem $1 $HWNDPARENT 1
  SetCtlColors $1 05070E FFD86B
  GetDlgItem $1 $HWNDPARENT 2
  SetCtlColors $1 F5E6C8 1A1208
  GetDlgItem $1 $HWNDPARENT 3
  SetCtlColors $1 F5E6C8 1A1208
  Pop $1
  Pop $0
FunctionEnd

Function GtmpDarkWelcome
  Call GtmpPaint
FunctionEnd

!macro customInstall
!macroend
!macro customUnInstall
!macroend
