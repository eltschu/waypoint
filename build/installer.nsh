; Lists Waypoint as a browser Windows knows about, so it shows up under
; Settings > Apps > Default apps. It does not change the current default browser.
!define WP_KEY "Software\Clients\StartMenuInternet\Waypoint"
!define WP_EXE "$INSTDIR\${APP_EXECUTABLE_FILENAME}"

!macro customInstall
  WriteRegStr HKCU "${WP_KEY}" "" "Waypoint"
  WriteRegStr HKCU "${WP_KEY}\DefaultIcon" "" "${WP_EXE},0"
  WriteRegStr HKCU "${WP_KEY}\shell\open\command" "" '"${WP_EXE}"'
  WriteRegStr HKCU "${WP_KEY}\Capabilities" "ApplicationName" "Waypoint"
  WriteRegStr HKCU "${WP_KEY}\Capabilities" "ApplicationDescription" "A web browser with its own look."
  WriteRegStr HKCU "${WP_KEY}\Capabilities" "ApplicationIcon" "${WP_EXE},0"
  WriteRegStr HKCU "${WP_KEY}\Capabilities\URLAssociations" "http" "WaypointURL"
  WriteRegStr HKCU "${WP_KEY}\Capabilities\URLAssociations" "https" "WaypointURL"
  WriteRegStr HKCU "${WP_KEY}\Capabilities\FileAssociations" ".html" "WaypointHTML"
  WriteRegStr HKCU "${WP_KEY}\Capabilities\FileAssociations" ".htm" "WaypointHTML"
  WriteRegStr HKCU "${WP_KEY}\Capabilities\StartMenu" "StartMenuInternet" "Waypoint"
  WriteRegStr HKCU "Software\RegisteredApplications" "Waypoint" "${WP_KEY}\Capabilities"

  WriteRegStr HKCU "Software\Classes\WaypointURL" "" "Waypoint Link"
  WriteRegStr HKCU "Software\Classes\WaypointURL" "URL Protocol" ""
  WriteRegStr HKCU "Software\Classes\WaypointURL\DefaultIcon" "" "${WP_EXE},0"
  WriteRegStr HKCU "Software\Classes\WaypointURL\shell\open\command" "" '"${WP_EXE}" "%1"'
  WriteRegStr HKCU "Software\Classes\WaypointHTML" "" "Waypoint Web Page"
  WriteRegStr HKCU "Software\Classes\WaypointHTML\DefaultIcon" "" "${WP_EXE},0"
  WriteRegStr HKCU "Software\Classes\WaypointHTML\shell\open\command" "" '"${WP_EXE}" "%1"'
!macroend

!macro customUnInstall
  DeleteRegKey HKCU "${WP_KEY}"
  DeleteRegValue HKCU "Software\RegisteredApplications" "Waypoint"
  DeleteRegKey HKCU "Software\Classes\WaypointURL"
  DeleteRegKey HKCU "Software\Classes\WaypointHTML"
!macroend
