#!/usr/bin/env python3
"""Copy src/<name> into the matching embedded payload of nav.dropdown.menus.plg.

usage: sync_plg.py [--check] [--root DIR] NAME [NAME ...]     |  sync_plg.py --self-test
Guards: only allow-listed runtime payloads; exactly one matching payload; no '\\r' or ']]>' in
source; source and PLG must share one line-ending style; all bytes outside the chosen payloads
and every other payload are verified unchanged; writes are byte-exact (newline=''), atomic.
--check reports drift without writing (exit 1 if any payload differs)."""
import os,re,stat,sys,tempfile
ALLOWED=('NavDropdownMenus.page','NavDropdownMenusSettings.page','provider.php','settings.php','nav-dropdowns.css','nav-dropdowns.js')
class SyncError(Exception):pass
def pattern(name):
    return re.compile(r'(<FILE Name="&runtime;/'+re.escape(name)+r'"[^>]*>\s*<INLINE><!\[CDATA\[)(.*?)(\]\]></INLINE>\s*</FILE>)',re.S)
def eol(text):
    crlf=text.count('\r\n');lf=text.count('\n')-crlf
    if crlf and lf:raise SyncError('mixed line endings')
    return 'crlf' if crlf else 'lf'
def sync_text(plg,sources):
    """sources: {name: text}. Returns new plg text; raises SyncError on any violation."""
    new=plg
    for name,src in sources.items():
        if name not in ALLOWED:raise SyncError('payload not allow-listed: '+name)
        if '\r' in src:raise SyncError('source contains CR: '+name)
        if ']]>' in src:raise SyncError('source contains CDATA terminator: '+name)
        if '\r' in plg:raise SyncError('PLG contains CR (refusing to mix line endings)')
        pat=pattern(name)
        if len(pat.findall(new))!=1:raise SyncError('expected exactly one payload for '+name)
        new=pat.sub(lambda m:m.group(1)+src+m.group(3),new,count=1)
    # everything except the chosen payloads must be byte-identical
    def skeleton(t):
        for n in ALLOWED:t=pattern(n).sub(lambda m:m.group(1)+('' if n in sources else m.group(2))+m.group(3),t,count=1)
        return t
    if skeleton(plg)!=skeleton(new):raise SyncError('unrelated content changed')
    for n in ALLOWED:
        if n not in sources and pattern(n).search(plg).group(2)!=pattern(n).search(new).group(2):raise SyncError('unrelated payload changed: '+n)
    return new
def write_atomic(path,text):
    """Replace path only after every byte is on disk; on any error path stays unchanged."""
    fd,tmp=tempfile.mkstemp(dir=os.path.dirname(path) or '.')
    try:
        with os.fdopen(fd,'w',newline='',encoding='utf-8') as f:
            f.write(text);f.flush();os.fsync(f.fileno())
        os.chmod(tmp,stat.S_IMODE(os.stat(path).st_mode))
        os.replace(tmp,path)
    except BaseException:
        os.unlink(tmp);raise
def main(argv):
    if argv[:1]==['--self-test']:return self_test()
    check='--check' in argv;argv=[a for a in argv if a!='--check'];root='.'
    if '--root' in argv:i=argv.index('--root');root=argv[i+1];del argv[i:i+2]
    names=argv
    if not names:raise SyncError('no payload names given')
    path=os.path.join(root,'nav.dropdown.menus.plg')
    plg=open(path,newline='',encoding='utf-8').read()
    sources={n:open(os.path.join(root,'src',n),newline='',encoding='utf-8').read() for n in names}
    new=sync_text(plg,sources)
    if check:
        print('IN SYNC' if new==plg else 'DRIFT: '+', '.join(n for n in names if sync_text(plg,{n:sources[n]})!=plg));return 0 if new==plg else 1
    if new!=plg:
        write_atomic(path,new)
    print('SYNCED' if new!=plg else 'ALREADY IN SYNC');return 0
def write_self_test():
    """A write that runs out of space must fail, keep the old file and leave no temp file."""
    with tempfile.TemporaryDirectory() as d:
        path=os.path.join(d,'x.plg')
        with open(path,'w') as f:f.write('old\n')
        os.chmod(path,0o644);write_atomic(path,'new\n')
        assert open(path).read()=='new\n' and os.listdir(d)==['x.plg']
        if os.name=='posix':assert stat.S_IMODE(os.stat(path).st_mode)==0o644
        try:import resource
        except ImportError:print('SKIP  full-disk check: not available on this system');return
        text='x'*230000;soft,hard=resource.getrlimit(resource.RLIMIT_FSIZE)
        resource.setrlimit(resource.RLIMIT_FSIZE,(len(text)-300,hard))
        try:write_atomic(path,text);failed=False
        except OSError:failed=True
        finally:resource.setrlimit(resource.RLIMIT_FSIZE,(soft,hard))
        if not failed or open(path).read()!='new\n' or os.listdir(d)!=['x.plg']:raise SystemExit('SYNC_SELF_TEST=FAIL incomplete write accepted')
def self_test():
    write_self_test()
    def blk(n,body):return f'<FILE Name="&runtime;/{n}" Mode="0644">\n<INLINE><![CDATA[{body}]]></INLINE>\n</FILE>\n'
    plg=''.join(blk(n,'old-'+n) for n in ALLOWED)+'<!-- tail -->\n'
    ok=sync_text(plg,{'nav-dropdowns.js':'new-js\n'})
    assert 'new-js\n' in ok and ok.count('old-')==5 and ok.endswith('<!-- tail -->\n')
    assert sync_text(ok,{'nav-dropdowns.js':'new-js\n'})==ok
    for label,fn in (('unknown payload',lambda:sync_text(plg,{'evil.php':'x'})),('CR in source',lambda:sync_text(plg,{'nav-dropdowns.js':'a\r\nb'})),
        ('CDATA terminator',lambda:sync_text(plg,{'nav-dropdowns.js':'a]]>b'})),('CRLF PLG',lambda:sync_text(plg.replace('\n','\r\n'),{'nav-dropdowns.js':'x'})),
        ('missing payload',lambda:sync_text(plg.replace('nav-dropdowns.js','x.js'),{'nav-dropdowns.js':'x'})),
        ('duplicate payload',lambda:sync_text(plg+blk('nav-dropdowns.js','dup'),{'nav-dropdowns.js':'x'}))):
        try:fn()
        except SyncError:continue
        raise SystemExit('SYNC_SELF_TEST=FAIL accepted: '+label)
    print('SYNC_SELF_TEST=PASS');return 0
if __name__=='__main__':
    try:sys.exit(main(sys.argv[1:]))
    except SyncError as e:print('sync_plg: refused:',e,file=sys.stderr);sys.exit(2)
    except OSError as e:print('sync_plg: failed:',e,file=sys.stderr);sys.exit(1)
