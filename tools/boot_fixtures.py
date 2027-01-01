#!/usr/bin/env python3
"""Synthetic Main-provider boot-pool fixtures (no Unraid runtime; not native qualification).
usage: boot_fixtures.py <page> [--baseline <v1.0.2 page>]   exit 0 = all pass"""
import json,os,subprocess,sys,tempfile,shutil
HERE=os.path.dirname(os.path.abspath(__file__))
def d(name,typ,mp,boot=None,status='DISK_OK',dev='x'):
    x={'name':name,'device':dev,'type':typ,'status':status,'fsMountpoint':mp}
    if boot is not None:x['bootPool']=boot
    return x
FLASH=d('flash','Flash','/boot',dev='sda')
def st(x,status):return dict(x,fsStatus=status)
def second(name,typ,dev='x'):return {'name':name,'device':dev,'type':typ,'status':'DISK_OK'}   # later members carry no mount or bootPool fields
# One SSD with boot and data, a pool of three and no array, as captured on a real 7.4.1 system with the array stopped (made-up names).
def one_ssd(status,mp):return [d('parity','Parity','',status='DISK_NP',dev=''),d('parity2','Parity','',status='DISK_NP',dev=''),st(d('big-pool','Cache','/mnt/big-pool',boot='no',dev='nvme0n1'),status),second('big-pool2','Cache','nvme1n1'),second('big-pool3','Cache','nvme2n1'),st(d('solo-pool','Cache',mp,boot='yes',dev='sda'),status),st(d('flash','Boot','/boot',dev='sda'),'Mounted')]
# Internal boot, as captured on a real 7.4.1 system: /boot is type Boot, listed last, on the boot pool's devices.
INTERNAL=[d('flash','Boot','/boot',dev='sdx'),second('flash2','Boot','sdy')]
NATIVE=[d('parity','Parity','',status='DISK_NP',dev=''),d('boot','Cache','/mnt/boot',boot='dedicated',dev='sdx'),second('boot2','Cache','sdy'),
        d('big-pool','Cache','/mnt/big-pool',boot='no'),second('big-pool2','Cache')]
# The full 7.4.1 layout under made-up names: two empty parity slots, a dedicated mirror, pools of two and four devices.
CAPTURED=[d('parity','Parity','',status='DISK_NP',dev=''),d('parity2','Parity','',status='DISK_NP',dev=''),NATIVE[1],NATIVE[2],
          d('big-pool','Cache','/mnt/big-pool',boot='no',dev='sdp'),second('big-pool2','Cache','sdq')]+[
          d('fast-pool','Cache','/mnt/fast-pool',boot='no',dev='nvme0n1')]+[second(f'fast-pool{i}','Cache',f'nvme{i-1}n1') for i in (2,3,4)]
ARR=[d('parity','Parity','',dev='sdb'),d('disk1','Data','/mnt/disk1',dev='sdc')]
CACHE=d('cache','Cache','/mnt/cache',boot='no',dev='sdd')
M='@MNT@'   # replaced with a real temp dir tree; existing dirs: boot, data, bootdata, pool2
A_ARR=[('Array Devices',),('disk1','/mnt/disk1')]
def tail(lbl,heading='Boot Pool'):return [('[sep]',),(heading,),(lbl,'/boot')]
USB_TAIL=tail('Boot (Flash)','Boot Device')
def nm(*xs):return list(xs)
# name: (disks, expected [(label,dir)|(heading,)|('[sep]',)], group)
CASES={
 # regression: unchanged v1.0.2 behavior
 'usb':([FLASH]+ARR+[CACHE],[('Pool Devices',),('Cache','/mnt/cache'),('[sep]',),('Array Devices',),('disk1','/mnt/disk1'),('[sep]',),('Boot Device',),('Boot (Flash)','/boot')],'reg'),
 'usb_empty_fsmp':([dict(FLASH,fsMountpoint='')]+ARR,[('Array Devices',),('disk1','/mnt/disk1'),('[sep]',),('Boot Device',),('Boot (Flash)','/boot')],'reg'),
 'usb_odd_fsmp_unchanged':([dict(FLASH,fsMountpoint='/mnt/boot')]+ARR,[('Array Devices',),('disk1','/mnt/disk1'),('[sep]',),('Boot Device',),('Boot (Flash)','/mnt/boot')],'reg'),
 'ordinary_multi_member':([FLASH]+ARR+[d('pool1','Cache','/mnt/pool1',boot='no'),d('pool12','Cache','/mnt/pool1')],[('Pool Devices',),('Pool','/mnt/pool1'),('[sep]',),('Array Devices',),('disk1','/mnt/disk1'),('[sep]',),('Boot Device',),('Boot (Flash)','/boot')],'reg'),
 # as captured on a real USB-booted 7.4.1 system: no array, one ordinary pool, flash last
 'usb_native_layout':([d('parity','Parity','',status='DISK_NP',dev=''),d('big-pool','Cache','/mnt/big-pool',boot='no'),second('big-pool2','Cache'),FLASH],[('Pool Devices',),('Big-pool','/mnt/big-pool'),('[sep]',),('Boot Device',),('Boot (Flash)','/boot')],'reg'),
 # dedicated
 'dedicated_mirror':(ARR+[d('boot','Cache','/mnt/boot',boot='dedicated'),d('boot2','Cache','/mnt/boot')]+INTERNAL,A_ARR+tail('Internal Boot(Dedicated)'),'new'),
 'dedicated_single_no_flash':(ARR+[d('boot','Cache','',boot='dedicated')],A_ARR+tail('Internal Boot(Dedicated)'),'new'),
 'dedicated_degraded_first':(ARR+[d('boot','Cache','',boot='dedicated',status='DISK_NP',dev=''),d('boot2','Cache','/mnt/boot',boot='no')]+INTERNAL,A_ARR+tail('Internal Boot(Dedicated)'),'new'),
 'dedicated_all_missing':(ARR+[d('boot','Cache','',boot='dedicated',status='DISK_NP',dev='')]+INTERNAL,A_ARR+tail('Internal Boot(Dedicated)'),'new'),
 'dedicated_plus_ordinary':(ARR+[d('boot','Cache','/mnt/boot',boot='dedicated'),CACHE,d('fast','Cache','/mnt/fast',boot='no')]+INTERNAL,[('Pool Devices',),('Cache','/mnt/cache'),('Fast','/mnt/fast'),('[sep]',),('Array Devices',),('disk1','/mnt/disk1')]+tail('Internal Boot(Dedicated)'),'new'),
 'dedicated_native_layout':(NATIVE+INTERNAL,[('Pool Devices',),('Big-pool','/mnt/big-pool')]+tail('Internal Boot(Dedicated)'),'new'),
 'dedicated_captured_two_pools':(CAPTURED+INTERNAL,[('Pool Devices',),('Big-pool','/mnt/big-pool'),('Fast-pool','/mnt/fast-pool')]+tail('Internal Boot(Dedicated)'),'new'),
 # one SSD: the captured layout without the second members (assumed, not captured)
 'dedicated_single_ssd':([x for x in NATIVE if x['name']!='boot2']+INTERNAL[:1],[('Pool Devices',),('Big-pool','/mnt/big-pool')]+tail('Internal Boot(Dedicated)'),'new'),
 'dedicated_first_boot_device_missing':(NATIVE+[d('flash','Boot','',status='DISK_NP',dev=''),d('flash2','Boot','/boot')],[('Pool Devices',),('Big-pool','/mnt/big-pool')]+tail('Internal Boot(Dedicated)'),'new'),
 # started from USB although a boot pool exists: the stick is the boot device
 'usb_boot_with_dedicated_pool':(NATIVE+[FLASH],[('Pool Devices',),('Big-pool','/mnt/big-pool')]+USB_TAIL,'new'),
 'usb_boot_with_combined_pool':([FLASH]+ARR+[d('bootdata','Cache',M+'/bootdata',boot='yes')],[('Pool Devices',),('Bootdata',M+'/bootdata'),('[sep]',)]+A_ARR+USB_TAIL,'new'),
 'usb_boot_with_unmounted_combined_pool':([FLASH]+ARR+[d('boot','Cache',M+'/boot',boot='yes')],A_ARR+USB_TAIL,'new'),
 # started from USB and the stick is lost: no boot entry (as v1.0.2), never "Internal Boot"
 'usb_boot_stick_missing':(NATIVE+[d('flash','Flash','',status='DISK_NP',dev='')],[('Pool Devices',),('Big-pool','/mnt/big-pool')],'new'),
 'usb_boot_stick_without_device':(NATIVE+[d('flash','Flash','/boot',dev='')],[('Pool Devices',),('Big-pool','/mnt/big-pool')],'new'),
 'internal_boot_wins_over_present_usb':(NATIVE+[dict(FLASH,name='usb')]+INTERNAL,[('Pool Devices',),('Big-pool','/mnt/big-pool')]+tail('Internal Boot(Dedicated)'),'new'),
 'internal_boot_without_flagged_pool':(ARR+[CACHE]+INTERNAL,[('Pool Devices',),('Cache','/mnt/cache'),('[sep]',)]+A_ARR+tail('Internal Boot'),'new'),
 'dedicated_never_shows_a_data_mount':(ARR+[d('boot','Cache',M+'/bootdata',boot='dedicated')]+INTERNAL,A_ARR+tail('Internal Boot(Dedicated)'),'new'),
 # mirrored combined pool that lost its first SSD: later members carry no mount fields
 'combined_first_missing_keeps_reported_mount':([d('bootdata','Cache',M+'/bootdata',boot='yes',status='DISK_NP',dev=''),second('bootdata2','Cache','sdy')]+INTERNAL,tail('Internal Boot')[1:]+[('Bootdata',M+'/bootdata')],'new'),
 'combined_first_missing_without_reported_mount':([d('tank','Cache','',boot='yes',status='DISK_NP',dev=''),second('tank2','Cache','sdy')]+INTERNAL,tail('Internal Boot')[1:]+[('Tank','/mnt/tank')],'new'),
 'combined_first_missing_not_mounted':([d('boot','Cache','/mnt/boot',boot='yes',status='DISK_NP',dev=''),second('boot2','Cache','sdy')]+INTERNAL,[('Boot Pool',),('Internal Boot','/boot')],'new'),
 'combined_first_missing_usb_boot':([d('tank','Cache','/mnt/tank',boot='yes',status='DISK_NP',dev=''),second('tank2','Cache','sdy'),FLASH],[('Pool Devices',),('Tank','/mnt/tank')]+USB_TAIL,'new'),
 # several flagged pools: the label names the pool whose devices hold /boot
 'multi_label_follows_boot_device':([d('apps','Cache',M+'/bootdata',boot='yes',dev='sdp')]+NATIVE+INTERNAL,[('Pool Devices',),('Big-pool','/mnt/big-pool')]+tail('Internal Boot(Dedicated)')+[('Apps',M+'/bootdata')],'new'),
 # combined boot+data
 'combined_verified_mount':(ARR+[d('bootdata','Cache',M+'/bootdata',boot='yes'),d('bootdata2','Cache',M+'/bootdata')]+INTERNAL,[('Array Devices',),('disk1','/mnt/disk1')]+tail('Internal Boot')+[('Bootdata',M+'/bootdata')],'new'),
 # data pool on the boot SSD, in the captured layout (assumed; a forum report shows bootPool="yes" and a mount at /mnt/<pool>)
 'combined_single_ssd':([d('bootdata','Cache',M+'/bootdata',boot='yes',dev='sdx')]+NATIVE[3:]+INTERNAL[:1],[('Pool Devices',),('Big-pool','/mnt/big-pool')]+tail('Internal Boot')+[('Bootdata',M+'/bootdata')],'new'),
 'combined_two_ssds':([d('bootdata','Cache',M+'/bootdata',boot='yes',dev='sdx'),second('bootdata2','Cache','sdy')]+NATIVE[3:]+INTERNAL,[('Pool Devices',),('Big-pool','/mnt/big-pool')]+tail('Internal Boot')+[('Bootdata',M+'/bootdata')],'new'),
 'combined_mount_absent_no_fabrication':(ARR+[d('boot','Cache',M+'/does-not-exist',boot='yes')]+INTERNAL,A_ARR+tail('Internal Boot'),'new'),
 'combined_empty_fsmp_no_fabrication':(ARR+[d('boot','Cache','',boot='yes')]+INTERNAL,A_ARR+tail('Internal Boot'),'new'),
 'combined_mount_is_boot_not_duplicated':(ARR+[d('boot','Cache','/boot',boot='yes')]+INTERNAL,A_ARR+tail('Internal Boot'),'new'),
 'combined_degraded_first_member':(ARR+[d('bootdata','Cache','',boot='yes',status='DISK_NP',dev=''),d('bootdata2','Cache',M+'/bootdata',boot='no')]+INTERNAL,[('Array Devices',),('disk1','/mnt/disk1')]+tail('Internal Boot')+[('Bootdata',M+'/bootdata')],'new'),
 'combined_existing_dir_but_not_mounted':(ARR+[d('boot','Cache',M+'/boot',boot='yes')]+INTERNAL,A_ARR+tail('Internal Boot'),'new'),
 'combined_relative_mount_rejected':(ARR+[d('boot','Cache','mnt/boot',boot='yes')]+INTERNAL,A_ARR+tail('Internal Boot'),'new'),
 # multiple flagged pools: not invalid
 'multi_dedicated_and_combined':(ARR+[d('boot','Cache','/mnt/boot',boot='dedicated'),d('bootdata','Cache',M+'/bootdata',boot='yes')]+INTERNAL,[('Array Devices',),('disk1','/mnt/disk1')]+tail('Internal Boot(Dedicated)')+[('Bootdata',M+'/bootdata')],'new'),
 'multi_two_combined_verified':(ARR+[d('bootdata','Cache',M+'/bootdata',boot='yes'),d('pool','Cache',M+'/pool2',boot='yes')]+INTERNAL,[('Array Devices',),('disk1','/mnt/disk1')]+tail('Internal Boot')+[('Bootdata',M+'/bootdata'),('Pool',M+'/pool2')],'new'),
 'multi_two_dedicated':(ARR+[d('boot','Cache','/mnt/boot',boot='dedicated'),d('boot_b','Cache','/mnt/boot_b',boot='dedicated')]+INTERNAL,A_ARR+tail('Internal Boot(Dedicated)'),'new'),
 # array disks that parity emulates: no device, but mounted (assumed field values)
 'emulated_disk_mounted':([FLASH]+ARR+[dict(d('disk2','Data','/mnt/disk2',status='DISK_NP_DSBL',dev=''),fsStatus='Mounted'),CACHE],[('Pool Devices',),('Cache','/mnt/cache'),('[sep]',),('Array Devices',),('disk1','/mnt/disk1'),('disk2','/mnt/disk2'),('[sep]',),('Boot Device',),('Boot (Flash)','/boot')],'new'),
 'emulated_disk_not_mounted':([FLASH]+ARR+[dict(d('disk2','Data','/mnt/disk2',status='DISK_NP_DSBL',dev=''),fsStatus='-')],A_ARR+USB_TAIL,'reg'),
 'missing_disk_without_status':([FLASH]+ARR+[d('disk2','Data','/mnt/disk2',status='DISK_NP',dev='')],A_ARR+USB_TAIL,'reg'),
 'missing_pool_disk_stays_hidden':([FLASH]+ARR+[dict(d('old','Cache','/mnt/old',boot='no',status='DISK_NP',dev=''),fsStatus='Mounted')],A_ARR+USB_TAIL,'reg'),
 # pools and disks that Unraid reports as not mounted are left out; what is mounted stays, also with its first disk missing
 'stopped_usb_all_hidden':([FLASH]+[st(x,'') for x in ARR]+[st(CACHE,'')],[('Boot Device',),('Boot (Flash)','/boot')],'new'),
 'stopped_other_status_values':([FLASH]+ARR[:1]+[st(ARR[1],'-'),st(CACHE,'Unmounted')],[('Boot Device',),('Boot (Flash)','/boot')],'new'),
 'stopped_internal_boot':([st(NATIVE[1],'')]+NATIVE[2:3]+[st(NATIVE[3],'')]+NATIVE[4:]+INTERNAL,[('Boot Pool',),('Internal Boot(Dedicated)','/boot')],'new'),
 'stopped_combined_pool_and_ordinary':([d('boot','Cache',M+'/boot',boot='yes',dev='sdx'),st(NATIVE[3],'')]+NATIVE[4:]+INTERNAL[:1],[('Boot Pool',),('Internal Boot','/boot')],'new'),
 'started_all_mounted':([FLASH]+ARR[:1]+[st(ARR[1],'Mounted'),st(CACHE,'Mounted')],[('Pool Devices',),('Cache','/mnt/cache'),('[sep]',)]+A_ARR+USB_TAIL,'reg'),
 'started_unmountable_ones_hidden':([FLASH]+ARR[:1]+[st(ARR[1],'Mounted'),st(d('disk2','Data','/mnt/disk2',dev='sde'),'Unmountable: unsupported or no file system'),st(CACHE,'Mounted'),st(d('new','Cache','/mnt/new',boot='no',dev='sdf'),'Unmountable: unsupported or no file system')],[('Pool Devices',),('Cache','/mnt/cache'),('[sep]',)]+A_ARR+USB_TAIL,'new'),
 'started_pool_first_disk_missing':([FLASH,st(d('fast','Cache','/mnt/fast',boot='no',status='DISK_NP',dev=''),'Mounted'),second('fast2','Cache','sdy')],[('Pool Devices',),('Fast','/mnt/fast')]+USB_TAIL,'reg'),
 'stopped_pool_first_disk_missing':([FLASH,st(d('fast','Cache','/mnt/fast',boot='no',status='DISK_NP',dev=''),''),second('fast2','Cache','sdy')],[('Boot Device',),('Boot (Flash)','/boot')],'new'),
 'pool_reported_mounted_by_a_later_disk':([FLASH,st(d('fast','Cache','/mnt/fast',boot='no',status='DISK_NP',dev=''),''),st(second('fast2','Cache','sdy'),'Mounted')],[('Pool Devices',),('Fast','/mnt/fast')]+USB_TAIL,'reg'),
 'pool_later_disks_report_nothing':([FLASH,st(d('fast','Cache','/mnt/fast',boot='no'),'Mounted'),st(second('fast2','Cache','sdy'),'')],[('Pool Devices',),('Fast','/mnt/fast')]+USB_TAIL,'reg'),
 'mounted_combined_pool_with_status':([st(d('bootdata','Cache',M+'/bootdata',boot='yes',dev='sdx'),'Mounted')]+INTERNAL[:1],tail('Internal Boot')[1:]+[('Bootdata',M+'/bootdata')],'new'),
 'captured_one_ssd_stopped':(one_ssd('-','/mnt/solo-pool'),[('Boot Pool',),('Internal Boot','/boot')],'new'),
 'captured_one_ssd_started':(one_ssd('Mounted',M+'/bootdata'),[('Pool Devices',),('Big-pool','/mnt/big-pool')]+tail('Internal Boot')+[('Solo-pool',M+'/bootdata')],'new'),
 # malformed / missing metadata -> treated as 'no' (ordinary pool, v1.0.2 behavior)
 'meta_missing':([FLASH]+ARR+[d('boot','Cache','/mnt/boot')],[('Pool Devices',),('Boot','/mnt/boot'),('[sep]',),('Array Devices',),('disk1','/mnt/disk1'),('[sep]',),('Boot Device',),('Boot (Flash)','/boot')],'reg'),
 'meta_empty':([FLASH]+ARR+[d('boot','Cache','/mnt/boot',boot='')],[('Pool Devices',),('Boot','/mnt/boot'),('[sep]',),('Array Devices',),('disk1','/mnt/disk1'),('[sep]',),('Boot Device',),('Boot (Flash)','/boot')],'reg'),
 'meta_unknown_value':([FLASH]+ARR+[d('boot','Cache','/mnt/boot',boot='maybe')],[('Pool Devices',),('Boot','/mnt/boot'),('[sep]',),('Array Devices',),('disk1','/mnt/disk1'),('[sep]',),('Boot Device',),('Boot (Flash)','/boot')],'reg'),
 'meta_non_scalar':([FLASH]+ARR+[d('boot','Cache','/mnt/boot',boot=['yes'])],[('Pool Devices',),('Boot','/mnt/boot'),('[sep]',),('Array Devices',),('disk1','/mnt/disk1'),('[sep]',),('Boot Device',),('Boot (Flash)','/boot')],'reg'),
 'meta_only_second_member_flagged':([FLASH]+ARR+[d('boot','Cache','/mnt/boot',boot='no'),d('boot2','Cache','/mnt/boot',boot='dedicated')],[('Pool Devices',),('Boot','/mnt/boot'),('[sep]',),('Array Devices',),('disk1','/mnt/disk1'),('[sep]',),('Boot Device',),('Boot (Flash)','/boot')],'reg'),
 'meta_case_and_space_tolerated':(ARR+[d('boot','Cache','/mnt/boot',boot=' DEDICATED ')]+INTERNAL,A_ARR+tail('Internal Boot(Dedicated)'),'new'),
 'non_cache_type_ignored':([FLASH]+ARR+[d('boot','Data','/mnt/boot',boot='dedicated')],[('Array Devices',),('disk1','/mnt/disk1'),('boot','/mnt/boot'),('[sep]',),('Boot Device',),('Boot (Flash)','/boot')],'reg'),  # a Data-type disk named boot is an array disk, never a boot pool
}
def render(main):
    out=[]
    for i in main:
        if i['type']=='separator':out.append(('[sep]',))
        elif i['type']=='heading':out.append((i['label'],))
        else:out.append((i['label'],(i['href'] or '').split('dir=')[-1].replace('%2F','/')))
    return out
def subst(o,mnt):
    if isinstance(o,str):return o.replace(M,mnt)
    if isinstance(o,list):return [subst(x,mnt) for x in o]
    if isinstance(o,dict):return {k:subst(v,mnt) for k,v in o.items()}
    if isinstance(o,tuple):return tuple(subst(x,mnt) for x in o)
    return o
def evaluate(page,disks,work,pn,mounted=(),translate=False):
    fn=os.path.join(work,'sc.json');json.dump({'disks':disks,'pool_name':pn,'mounted':list(mounted),'translate':translate},open(fn,'w'))
    r=subprocess.run(['php']+(['-d','disable_functions=_'] if translate else [])+[os.path.join(HERE,'boot_provider_harness.php'),page,fn,work],capture_output=True,text=True)
    return json.loads(r.stdout) if r.stdout else {'error':r.stderr}
def unit_mount_checks(page,work):
    """Negative/positive controls for the real jnd_data_mount_available() using real filesystems."""
    fails=0;root=work+'/mnt'
    os.makedirs(root+'/unmounted');os.makedirs(root+'/realdir');os.symlink(root+'/realdir',root+'/linkdir');open(root+'/afile','w').close()
    mounted_ok=os.path.ismount('/dev/shm') and os.stat('/dev/shm').st_dev!=os.stat('/dev').st_dev
    ctl=[('unmounted dir (stale metadata)',root+'/unmounted',root,False),('symlink to dir',root+'/linkdir',root,False),
         ('regular file',root+'/afile',root,False),('missing path (unavailable fs)',root+'/gone',root,False),
         ('root itself','/dev','/dev',False),('nested path','/dev/shm/x','/dev',False),('dotdot leaf','/dev/..','/dev',False),
         ('traversal','/dev/shm/../shm','/dev',False),('relative path','shm','/dev',False),('empty','','/dev',False),
         ('outside root /etc','/etc','/dev',False),('/boot with /mnt root','/boot','/mnt',False),('default root /mnt rejects /dev/shm','/dev/shm',None,False),
         ('symlinked ancestor (realpath mismatch)','/proc/self/root/dev/shm','/proc/self/root/dev',False)]
    if mounted_ok:ctl+=[('REAL mount /dev/shm','/dev/shm','/dev',True),('REAL mount trailing slash','/dev/shm/','/dev',True),('REAL mount /dev/pts','/dev/pts','/dev',True)]
    else:print('SKIP  real-mount positive controls: /dev/shm is not a distinct mount here')
    cases=[[c[1]]+([c[2]] if c[2] else []) for c in ctl]
    r=subprocess.run(['php',os.path.join(HERE,'extract_fn.php'),page,json.dumps(cases)],capture_output=True,text=True)
    try:res=[x[1] for x in json.loads(r.stdout)]
    except Exception:print('FAIL mount unit harness',r.stderr);return 1
    for (label,_,_,exp),got in zip(ctl,res):
        ok=(got==exp);fails+=0 if ok else 1;print(('PASS' if ok else 'FAIL'),'[mount-unit]',label,'->','accept' if got else 'reject')
    return fails
def translation_checks(page,base,work):
    """Only boot-pool texts may be translated; USB output must equal v1.0.2 in every language."""
    fails=0
    for name,exp in (('usb',CASES['usb'][1]),('dedicated_mirror',A_ARR+tail('T:Internal Boot(Dedicated)','T:Boot Pool'))):
        disks=CASES[name][0];got=evaluate(page,disks,work,'none',translate=True)
        ok='error' not in got and render(got['main'])==exp and not got['warnings']
        if ok and base and name=='usb':ok=evaluate(base,disks,work,'none',translate=True).get('main')==got['main']
        fails+=0 if ok else 1;print(('PASS' if ok else 'FAIL'),'[translated]',name)
        if not ok:print('   expected',exp);print('   got     ',render(got['main']) if 'main' in got else got)
    return fails
def main():
    page=sys.argv[1];base=sys.argv[sys.argv.index('--baseline')+1] if '--baseline' in sys.argv else None
    work=tempfile.mkdtemp(prefix='jndfx');fails=0
    try:
        os.makedirs(work+'/docroot/plugins/dynamix.plugin.manager/include');open(work+'/docroot/plugins/dynamix.plugin.manager/include/PluginHelpers.php','w').close()
        mnt=work+'/mnt'
        for n in ('boot','bootdata','pool2'):os.makedirs(f'{mnt}/{n}')
        for pn in ('none','stub'):
            for name,(disks,exp,grp) in CASES.items():
                disks=subst(disks,mnt);exp=subst(exp,mnt)
                got=evaluate(page,disks,work,pn,[mnt+'/bootdata',mnt+'/pool2','/mnt/tank'])
                ok='error' not in got and render(got['main'])==[tuple(e) for e in exp] and not got['warnings']
                note=''
                if ok and base and grp=='reg':
                    b=evaluate(base,disks,work,pn,[mnt+'/bootdata',mnt+'/pool2','/mnt/tank'])
                    if b.get('main')!=got['main']:ok=False;note=' (differs from v1.0.2 baseline)'
                print(('PASS' if ok else 'FAIL'),f'[pool_name={pn}]',name+note)
                if not ok:
                    fails+=1;print('   expected',exp);print('   got     ',render(got['main']) if 'main' in got else got,got.get('warnings'))
        fails+=translation_checks(page,base,work)
        fails+=unit_mount_checks(page,work)
    finally:shutil.rmtree(work,ignore_errors=True)
    print(f'BOOT_FIXTURES={"PASS" if not fails else "FAIL"} cases={len(CASES)*2}+mount-unit failures={fails}');sys.exit(1 if fails else 0)
main()
