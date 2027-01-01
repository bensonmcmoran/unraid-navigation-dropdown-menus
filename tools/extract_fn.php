<?php // usage: php extract_fn.php <page> <json-cases>; evaluates the REAL jnd_data_mount_available() from the page source
$src=str_replace("\r",'',file_get_contents($argv[1]));
if(!preg_match('/if \(!function_exists\(\'jnd_data_mount_available\'\)\) \{.*?\n\}\n/s',$src,$m)){fwrite(STDERR,"function not found\n");exit(2);}
eval($m[0]); $out=[];
foreach(json_decode($argv[2],true) as $c){ $out[]=[$c[0], isset($c[1])?jnd_data_mount_available($c[0],$c[1]):jnd_data_mount_available($c[0])]; }
echo json_encode($out);
