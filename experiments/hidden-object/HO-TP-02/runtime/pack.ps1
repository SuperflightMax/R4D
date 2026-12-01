param()
$ErrorActionPreference='Stop'
$tp02SourcePath='K:\Agents\R4D\Review\HO-AF-01\C-ship-bakery\HO-AF-01_C_selected-master_from-C2-correction01_20261119T085657Z.png'
$tp02TargetPath='K:\Agents\R4D\Review\HO-TP-02\runtime'
$tp02ExpectedHash='f6f96897290470778067ae15cba408418673f7578c38195736bee60fb822a65e'
function Get-Tp02Hash([byte[]]$tp02Bytes){
 $tp02Provider=[Security.Cryptography.SHA256]::Create()
 try{return ([BitConverter]::ToString($tp02Provider.ComputeHash($tp02Bytes))).Replace('-','').ToLowerInvariant()}finally{$tp02Provider.Dispose()}
}
function Read-Tp02Png($tp02Entry){
 $tp02Bytes=[IO.File]::ReadAllBytes($tp02Entry.path)
 $tp02Hash=Get-Tp02Hash $tp02Bytes
 if($tp02Hash -ne $tp02Entry.sha256 -or $tp02Bytes.Length -ne $tp02Entry.bytes){throw ('STOP: input bytes/hash mismatch: '+$tp02Entry.path)}
 $tp02Width=$tp02Bytes[16]*16777216+$tp02Bytes[17]*65536+$tp02Bytes[18]*256+$tp02Bytes[19]
 $tp02Height=$tp02Bytes[20]*16777216+$tp02Bytes[21]*65536+$tp02Bytes[22]*256+$tp02Bytes[23]
 if($tp02Width -ne 1672 -or $tp02Height -ne 941 -or $tp02Entry.width -ne 1672 -or $tp02Entry.height -ne 941){throw ('STOP: normalized full-source size required: '+$tp02Entry.path)}
 return [ordered]@{path=$tp02Entry.path;bytes=$tp02Bytes.Length;sha256=$tp02Hash;width=1672;height=941;dataUrl='data:image/png;base64,'+[Convert]::ToBase64String($tp02Bytes)}
}
$tp02SourceBytes=[IO.File]::ReadAllBytes($tp02SourcePath)
$tp02SourceHash=Get-Tp02Hash $tp02SourceBytes
if($tp02SourceHash -ne $tp02ExpectedHash){throw 'STOP: exact C2 mismatch.'}
$tp02Source=[ordered]@{path=$tp02SourcePath;bytes=$tp02SourceBytes.Length;sha256=$tp02SourceHash;width=1672;height=941;dataUrl='data:image/png;base64,'+[Convert]::ToBase64String($tp02SourceBytes)}
$tp02Art=$null
$tp02BindingPath=Join-Path $PSScriptRoot 'ART_BINDING.json'
$tp02Inputs=@()
# This owned adapter is created only after CTO addresses the exact complete
# artist manifest. Never scan artist folders or infer a latest/partial package.
if(Test-Path -LiteralPath $tp02BindingPath){
 $tp02Binding=Get-Content -LiteralPath $tp02BindingPath -Raw|ConvertFrom-Json
 if($tp02Binding.sourceSha256 -ne $tp02ExpectedHash -or ($tp02Binding.roi -join ',') -ne '650,560,330,255'){throw 'STOP: binding source/ROI mismatch.'}
 if(-not $tp02Binding.identity.path -or $tp02Binding.identity.sha256 -notmatch '^[a-f0-9]{64}$'){throw 'STOP: exact artist manifest identity required.'}
 $tp02ManifestBytes=[IO.File]::ReadAllBytes($tp02Binding.identity.path)
 if((Get-Tp02Hash $tp02ManifestBytes) -ne $tp02Binding.identity.sha256){throw 'STOP: addressed artist manifest changed.'}
 if(-not $tp02Binding.artStatus){throw 'STOP: explicit art status/limitations required.'}
 $tp02Art=[ordered]@{identity=$tp02Binding.identity;sourceSha256=$tp02ExpectedHash;artStatus=$tp02Binding.artStatus;frames=[ordered]@{};hits=[ordered]@{};transitions=[ordered]@{};nativeControls=$tp02Binding.nativeControls;declaredRisks=$tp02Binding.declaredRisks}
 $tp02Inputs+=@([ordered]@{path=$tp02SourcePath;bytes=$tp02SourceBytes.Length;sha256=$tp02ExpectedHash;width=1672;height=941})
 foreach($tp02State in @('a_removed','b_removed','both_removed')){
  if(-not $tp02Binding.frames.$tp02State){throw ('STOP: incomplete full art package, state '+$tp02State)}
  $tp02Art.frames[$tp02State]=Read-Tp02Png $tp02Binding.frames.$tp02State
  $tp02Inputs+=@($tp02Binding.frames.$tp02State)
 }
 foreach($tp02State in @('both','a_removed','b_removed')){
  $tp02Art.hits[$tp02State]=[ordered]@{}
  $tp02Items=if($tp02State -eq 'both'){@('A','B')}elseif($tp02State -eq 'a_removed'){@('B')}else{@('A')}
  foreach($tp02Item in $tp02Items){
   if(-not $tp02Binding.hits.$tp02State.$tp02Item){throw ('STOP: missing visible mask '+$tp02State+'/'+$tp02Item)}
   $tp02Art.hits[$tp02State][$tp02Item]=Read-Tp02Png $tp02Binding.hits.$tp02State.$tp02Item
   $tp02Inputs+=@($tp02Binding.hits.$tp02State.$tp02Item)
  }
 }
 foreach($tp02Key in @('both>a_removed','both>b_removed','a_removed>both_removed','b_removed>both_removed')){
  $tp02Edge=$tp02Binding.transitions.$tp02Key
  if(-not $tp02Edge.mask){throw ('STOP: missing exact transition support '+$tp02Key)}
  $tp02Art.transitions[$tp02Key]=[ordered]@{from=$tp02Edge.from;to=$tp02Edge.to;item=$tp02Edge.item;durationMs=$tp02Edge.durationMs;changedPixels=$tp02Edge.changedPixels;destinationSha256=$tp02Edge.destinationSha256;mask=Read-Tp02Png $tp02Edge.mask}
  $tp02Inputs+=@($tp02Edge.mask)
 }
}
$tp02Files=@('index.html','style.css','app.js','pack.ps1','author-check.cjs','integration-pending-check.cjs','integration-author-check.cjs','integration-update-check.cjs','README.md','ART_CONTRACT.md')
foreach($tp02Name in $tp02Files){if(-not(Test-Path -LiteralPath (Join-Path $PSScriptRoot $tp02Name))){throw ('Missing source: '+$tp02Name)}}
if(-not(Test-Path -LiteralPath $tp02TargetPath)){New-Item -ItemType Directory -Path $tp02TargetPath|Out-Null}
foreach($tp02Name in $tp02Files){
 $tp02From=Join-Path $PSScriptRoot $tp02Name;$tp02To=Join-Path $tp02TargetPath $tp02Name
 if([IO.Path]::GetFullPath($tp02From) -ne [IO.Path]::GetFullPath($tp02To)){Copy-Item -LiteralPath $tp02From -Destination $tp02To}
}
$tp02Utf8=New-Object Text.UTF8Encoding($false)
[IO.File]::WriteAllText((Join-Path $tp02TargetPath 'assets.js'),'window.HOTP02_SOURCE = '+($tp02Source|ConvertTo-Json -Compress)+';'+[Environment]::NewLine+'window.HOTP02_ART = '+($tp02Art|ConvertTo-Json -Depth 9 -Compress)+';'+[Environment]::NewLine,$tp02Utf8)
$tp02PackageNames=@($tp02Files)+'assets.js'
if($tp02Art){Copy-Item -LiteralPath $tp02BindingPath -Destination (Join-Path $tp02TargetPath 'ART_BINDING.json');Copy-Item -LiteralPath $tp02Binding.identity.path -Destination (Join-Path $tp02TargetPath 'ARTIST_MANIFEST.json');$tp02PackageNames+=@('ART_BINDING.json','ARTIST_MANIFEST.json')}
$tp02Inventory=foreach($tp02Name in $tp02PackageNames){$tp02File=Join-Path $tp02TargetPath $tp02Name;[ordered]@{path=$tp02Name;bytes=(Get-Item -LiteralPath $tp02File).Length;sha256=(Get-FileHash -LiteralPath $tp02File -Algorithm SHA256).Hash.ToLowerInvariant()}}
$tp02Package=[ordered]@{checkpoint=if($tp02Art){'ART_BOUND_CANDIDATE_ART_PARTIAL'}else{'CODE_READY_FOR_ART_ART_PENDING'};createdUtc=[DateTime]::UtcNow.ToString('o');sourcePath=$tp02SourcePath;sourceSha256=$tp02ExpectedHash;sourceSize=@(1672,941);admittedRoi=@(650,560,330,255);detailViewRect=@(760,610,170,100);artistManifest=if($tp02Art){$tp02Binding.identity}else{$null};inputs=@($tp02Inputs);files=@($tp02Inventory)}
[IO.File]::WriteAllText((Join-Path $tp02TargetPath 'PACKAGE_MANIFEST.json'),($tp02Package|ConvertTo-Json -Depth 8)+[Environment]::NewLine,$tp02Utf8)
Write-Output (Join-Path $tp02TargetPath 'index.html')
