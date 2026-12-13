; Crochets de l'installeur NSIS de Virgule.

; À la désinstallation : retire l'inscription de l'extension navigateur (réglage
; « Extension navigateur »), pour que rien ne reste derrière Virgule.
!macro NSIS_HOOK_POSTUNINSTALL
  DeleteRegKey HKCU "Software\Google\Chrome\NativeMessagingHosts\io.github.nalro_ia.virgule"
  DeleteRegKey HKCU "Software\Microsoft\Edge\NativeMessagingHosts\io.github.nalro_ia.virgule"
!macroend
