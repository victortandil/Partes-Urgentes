; Instalador por usuario: no pide permisos de administrador y no toca los datos guardados
; La carpeta y el programa conservan el nombre anterior para que se actualice encima y no se pierdan los datos
; Con /DCoord se arma SIPRE Coordinación: otro programa, otra carpeta y otros datos
#ifdef Coord
  #define Nombre "SIPRE Coordinación"
  #define Id "{{C4E0B7D2-8A15-4F3E-B6A9-51D7F20C6E83}"
  #define Exe "SipreCoordinacion"
  #define Carpeta "SIPRE Coordinacion"
  #define Salida "SIPRE-Coordinacion-instalador"
#else
  #define Nombre "SIPRE Gestión"
  #define Id "{{7B1E5C0A-52C6-4C5B-9F0E-3A6B6E0D9C41}"
  #define Exe "PartesUrgentes"
  #define Carpeta "Partes Urgentes"
  #define Salida "Partes-Urgentes-instalador"
#endif
[Setup]
AppId={#Id}
AppName={#Nombre}
AppVersion={#Version}
AppPublisher=victortandil
DefaultDirName={localappdata}\Programs\{#Carpeta}
DisableDirPage=yes
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
OutputDir=..\dist
OutputBaseFilename={#Salida}
SetupIconFile=icono.ico
UninstallDisplayIcon={app}\{#Exe}.exe
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
CloseApplications=no
[Languages]
Name: "es"; MessagesFile: "compiler:Languages\Spanish.isl"
[InstallDelete]
Type: filesandordirs; Name: "{app}\_internal"
#ifndef Coord
; accesos directos con el nombre anterior
Type: files; Name: "{userdesktop}\Partes Urgentes.lnk"
Type: files; Name: "{userprograms}\Partes Urgentes.lnk"
Type: files; Name: "{userstartup}\Partes Urgentes.lnk"
#endif
[Files]
Source: "..\dist\{#Exe}\*"; DestDir: "{app}"; Flags: recursesubdirs ignoreversion
[Icons]
Name: "{userdesktop}\{#Nombre}"; Filename: "{app}\{#Exe}.exe"
Name: "{userprograms}\{#Nombre}"; Filename: "{app}\{#Exe}.exe"
Name: "{userstartup}\{#Nombre}"; Filename: "{app}\{#Exe}.exe"; Parameters: "--fondo"
[Run]
Filename: "{app}\{#Exe}.exe"; Description: "Abrir {#Nombre}"; Flags: nowait postinstall skipifsilent
Filename: "{app}\{#Exe}.exe"; Parameters: "--fondo"; Flags: nowait; Check: Reabrir
[UninstallRun]
Filename: "{sys}\taskkill.exe"; Parameters: "/F /IM {#Exe}.exe"; Flags: runhidden; RunOnceId: "Cerrar"
[Code]
function Reabrir: Boolean;
begin
  Result := ExpandConstant('{param:ABRIR|0}') = '1';
end;
function PrepareToInstall(var NeedsRestart: Boolean): String;
var R: Integer;
begin
  Exec(ExpandConstant('{sys}\taskkill.exe'), '/F /IM {#Exe}.exe', '', SW_HIDE, ewWaitUntilTerminated, R);
  Sleep(1200);
  Result := '';
end;
