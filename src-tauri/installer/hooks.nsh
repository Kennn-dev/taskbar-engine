; Chạy trước khi chép file. Tauri (`minimumWebview2Version`) chỉ cố cập nhật WebView2: máy
; không có trình cập nhật, hoặc người dùng bấm "Ignore", thì vẫn cài tiếp. App cần đúng
; version này để chặn plugin gửi dữ liệu ra ngoài (ADR 0010), nên ở đây dừng hẳn.
!macro NSIS_HOOK_PREINSTALL
  Push $R0
  Push $R1
  StrCpy $R0 ""
  ${If} ${RunningX64}
    ReadRegStr $R0 HKLM "SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}" "pv"
  ${Else}
    ReadRegStr $R0 HKLM "SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}" "pv"
  ${EndIf}
  ${If} $R0 == ""
    ReadRegStr $R0 HKCU "SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}" "pv"
  ${EndIf}
  ${If} $R0 == ""
    StrCpy $R0 "0"
  ${EndIf}
  ${VersionCompare} "${MINIMUMWEBVIEW2VERSION}" "$R0" $R1
  ${If} $R1 = 1
    MessageBox MB_ICONSTOP|MB_OK "Cần Microsoft Edge WebView2 từ bản ${MINIMUMWEBVIEW2VERSION} (máy đang có: $R0). Hãy chạy Windows Update hoặc cài WebView2 mới, rồi cài lại.$\r$\n$\r$\nMicrosoft Edge WebView2 ${MINIMUMWEBVIEW2VERSION} or newer is required (installed: $R0). Run Windows Update or install the latest WebView2, then try again." /SD IDOK
    SetErrorLevel 2
    Abort
  ${EndIf}
  !insertmacro REMOVE_OLD_NAME
  Pop $R1
  Pop $R0
!macroend

; App từng tên là "Taskbar Decor". Windows coi tên mới là một app khác, nên phải tự gỡ bản cũ,
; nếu không máy có hai bản. Gỡ kiểu im lặng (`/S`) không xóa dữ liệu của người dùng: hai tên
; dùng chung một thư mục dữ liệu. Đang bật khởi động cùng Windows thì chuyển sang bản mới.
!macro REMOVE_OLD_NAME
  ReadRegStr $R0 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\Taskbar Decor" "InstallLocation"
  ${If} $R0 != ""
    StrCpy $R1 $R0 1
    ${If} $R1 == '"'
      StrCpy $R0 $R0 -1 1
    ${EndIf}
    ReadRegStr $R1 HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Taskbar Decor"
    ; `_?=` để chờ gỡ xong; đổi lại phải tự xóa file gỡ cài đặt.
    ExecWait '"$R0\uninstall.exe" /S _?=$R0'
    Delete "$R0\uninstall.exe"
    RMDir "$R0"
    ${If} $R1 != ""
      WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${PRODUCTNAME}" '"$INSTDIR\${MAINBINARYNAME}.exe"'
    ${EndIf}
  ${EndIf}
!macroend
