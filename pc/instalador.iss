; Instalador por usuario: no pide permisos de administrador y no toca los datos guardados
; La carpeta y el programa conservan el nombre anterior para que se actualice encima y no se pierdan los datos
#define Nombre "SIPRE Gestión"
[Setup]
AppId={{7B1E5C0A-52C6-4C5B-9F0E-3A6B6E0D9C41}
AppName={#Nombre}
AppVersion={#Version}
AppPublisher=victortandil
DefaultDirName={localappdata}\Programs\Partes Urgentes
DisableDirPage=yes
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
OutputDir=..\dist
OutputBaseFilename=Partes-Urgentes-instalador
SetupIconFile=icono.ico
UninstallDisplayIcon={app}\PartesUrgentes.exe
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
; accesos directos con el nombre anterior
Type: files; Name: "{userdesktop}\Partes Urgentes.lnk"
Type: files; Name: "{userprograms}\Partes Urgentes.lnk"
Type: files; Name: "{userstartup}\Partes Urgentes.lnk"
[Files]
Source: "..\dist\PartesUrgentes\*"; DestDir: "{app}"; Flags: recursesubdirs ignoreversion
[Icons]
Name: "{userdesktop}\{#Nombre}"; Filename: "{app}\PartesUrgentes.exe"
Name: "{userprograms}\{#Nombre}"; Filename: "{app}\PartesUrgentes.exe"
Name: "{userstartup}\{#Nombre}"; Filename: "{app}\PartesUrgentes.exe"; Parameters: "--fondo"
[Run]
Filename: "{app}\PartesUrgentes.exe"; Description: "Abrir {#Nombre}"; Flags: nowait postinstall skipifsilent
Filename: "{app}\PartesUrgentes.exe"; Parameters: "--fondo"; Flags: nowait; Check: Reabrir
[UninstallRun]
Filename: "{sys}\taskkill.exe"; Parameters: "/F /IM PartesUrgentes.exe"; Flags: runhidden; RunOnceId: "Cerrar"
[Code]
function Reabrir: Boolean;
begin
  Result := ExpandConstant('{param:ABRIR|0}') = '1';
end;
function PrepareToInstall(var NeedsRestart: Boolean): String;
var R: Integer;
begin
  Exec(ExpandConstant('{sys}\taskkill.exe'), '/F /IM PartesUrgentes.exe', '', SW_HIDE, ewWaitUntilTerminated, R);
  Sleep(1200);
  Result := '';
end;
