#!/usr/bin/env python3
"""Runs the real page, provider.php and settings.php with made-up data (no Unraid runtime).
usage: php_fixtures.py [<src folder>]   exit 0 = all pass"""
import json,os,re,shutil,signal,subprocess,sys,tempfile
HERE=os.path.dirname(os.path.abspath(__file__))
SRC=sys.argv[1] if len(sys.argv)>1 else os.path.join(HERE,'..','src')
def read(n):
    with open(os.path.join(SRC,n),encoding='utf-8',newline='') as f:return f.read().replace('\r','')
def php(code,work,args=(),limit=False):
    fn=os.path.join(work,'t.php')
    with open(fn,'wb') as f:f.write(code if isinstance(code,bytes) else code.encode())
    def full():
        # Every write fails, like on a full drive. Python reports it as an error, not as a signal.
        import resource
        signal.signal(signal.SIGXFSZ,signal.SIG_IGN);resource.setrlimit(resource.RLIMIT_FSIZE,(0,0))
    return subprocess.run(['php','-d','display_errors=0','-d','disable_functions=_',*args,fn],capture_output=True,preexec_fn=full if limit else None)
def page(work,shares='[]',users='[]',lang=False):
    body=read('NavDropdownMenus.page').split('---\n',1)[1]
    tr="function _($s){return str_replace(\"'\",'&apos;',['Display Settings'=>\"Param\\u{e8}tres d'affichage\"][$s]??$s);}" if lang else ''
    code=("<?php "+tr+"function find_pages($m){return $m==='Settings'?[['name'=>'DisplaySettings','Title'=>'Display Settings','root'=>'plugins/x'],['name'=>'New','Title'=>\"What's <b>New</b>\",'root'=>'plugins/x']]:[];}"
          "$var=['version'=>'7.4.1'];$display=[];$disks=[];$docroot="+json.dumps(work+'/docroot')+";$shares="+shares+";$users="+users+";?>"+body)
    out=php(code,work).stdout
    m=re.search(rb'JND_BOOTSTRAP = (.*);\n',out)
    return (json.loads(m[1]) if m and m[1] else None),out.decode('utf-8','replace')
def main():
    fails=0
    def check(name,ok,info=''):
        nonlocal fails
        fails+=0 if ok else 1;print('PASS' if ok else 'FAIL',name,'' if ok else info)
    work=tempfile.mkdtemp(prefix='jndphp')
    try:
        inc=work+'/docroot/plugins/dynamix.plugin.manager/include';os.makedirs(inc);open(inc+'/PluginHelpers.php','w').close()
        rt=work+'/docroot/plugins/nav.dropdown.menus';os.makedirs(rt)
        for n,t in (('nav-dropdowns.js',1700000001),('nav-dropdowns.css',1700000002)):
            open(rt+'/'+n,'w').close();os.utime(rt+'/'+n,(t,t))
        boot,html=page(work,shares='["B\\xfccher"=>["name"=>"B\\xfccher"],"ok"=>["name"=>"ok"]]')
        labels=[i['label'] for i in boot['providers']['Shares']] if boot else None
        check('finding 4: a share name in an old encoding keeps the menus',labels is not None and set(labels)=={'B\ufffdcher','ok'},labels)
        check('finding 4: its link still names the real folder',bool(boot) and any(i['href'].endswith('B%FCcher') for i in boot['providers']['Shares']))
        check('reinstalled build is loaded: file time in the addresses','nav-dropdowns.js?v=1.0.3-1700000001"' in html and 'nav-dropdowns.css?v=1.0.3-1700000002"' in html)
        boot,_=page(work,lang=True);labels=[i['label'] for i in boot['providers']['Settings']]
        check('finding 8: apostrophe in translated names',labels==["Param\u00e8tres d'affichage","What's New"],labels)

        mounts=work+'/mounts'
        with open(mounts,'wb') as f:f.write(b'a /mnt/remotes/NAS_Media cifs rw 0 0\nb /mnt/remotes/NAS_media cifs rw 0 0\nb /mnt/remotes/NAS_media cifs rw 0 0\nc /mnt/remotes/B\xfccher nfs rw 0 0\nd /mnt/disks/x xfs rw 0 0\n')
        prov=read('provider.php')
        for a,b in (('/proc/mounts',mounts),('/usr/local/emhttp/plugins/unassigned.devices',work)):
            assert a in prov;prov=prov.replace(a,b)
        r=php("<?php $_GET['provider']='ud_remotes';$_SERVER['REQUEST_METHOD']='GET';$_SERVER['DOCUMENT_ROOT']='/x';?>"+prov,work).stdout
        got=[i['label'] for i in json.loads(r)['items']] if r else None
        check('finding 12: remote shares that differ in case, each once',got is not None and sorted(got)==['B\ufffdcher','NAS_Media','NAS_media'],got)

        droot=work+'/provider'
        for f,c in (('/webGui/include/Helpers.php',''),('/plugins/dynamix.docker.manager/include/DockerClient.php','''<?php
            class DockerClient{function getDockerContainers(){$r=[];foreach(['Exited (1) 5 seconds ago','Exited (0) 1 second ago','Exited (137) Less than a second ago','Exited (-1) 59 seconds ago','Exited (0) About a minute ago','Exited (0) 3 hours ago','Up 5 seconds','Created','None',null] as $i=>$s)$r[]=['Name'=>"c$i",'Id'=>"id$i",'Status'=>$s];return $r;}}
            class DockerTemplates{function getAllInfo(){return ['c6'=>['running'=>true]];}}''')):
            os.makedirs(os.path.dirname(droot+f),exist_ok=True)
            with open(droot+f,'w') as h:h.write(c)
        r=php("<?php $_GET['provider']='docker';$_SERVER['REQUEST_METHOD']='GET';$_SERVER['DOCUMENT_ROOT']="+json.dumps(droot)+";?>"+prov,work).stdout
        got=[(i['state'],i['exitedAgo']) for i in json.loads(r)['items']] if r else None
        check('containers: seconds since the stop, only within the first two minutes',got==[('stopped',5),('stopped',1),('stopped',0),('stopped',59),('stopped',60),('stopped',None)]+[('started',None)]+[('stopped',None)]*3,got)

        cfg=work+'/cfg';sett=read('settings.php');assert '/boot/config/plugins/nav.dropdown.menus' in sett
        keys=re.findall(r"'([a-z_]+)' => '[A-Z_]+'",sett)
        post=lambda hover:"<?php $_SERVER['REQUEST_METHOD']='POST';$_POST="+'['+','.join(f"'{k}'=>'1'" for k in keys)+f",'hover_open_ms'=>'{hover}','sort_mode'=>'unraid'];?>"+sett.replace('/boot/config/plugins/nav.dropdown.menus',cfg)
        r=json.loads(php(post('200'),work).stdout);file=cfg+'/nav.dropdown.menus.cfg';saved=open(file).read() if os.path.exists(file) else ''
        check('settings are saved',r['ok'] and 'HOVER_OPEN_MS="200"' in saved and saved.count('\n')==len(keys)+2 and os.listdir(cfg)==['nav.dropdown.menus.cfg'],r)
        check('settings file mode',os.stat(file).st_mode&0o777==0o644)
        if os.name=='posix':
            r=json.loads(php(post('75'),work,limit=True).stdout or b'{}')
            check('finding 13: a full drive is reported and keeps the old settings',r.get('ok') is False and open(file).read()==saved,r)
            check('finding 13: no temporary file is left',os.listdir(cfg)==['nav.dropdown.menus.cfg'],os.listdir(cfg))
        else:print('SKIP  full-drive check: not available on this system')
        check('settings reach the drive before the old file is replaced',0<sett.find('fsync(')<sett.find('rename('))
    finally:shutil.rmtree(work,ignore_errors=True)
    print('PHP_FIXTURES='+('PASS' if not fails else f'FAIL failures={fails}'));sys.exit(1 if fails else 0)
main()
