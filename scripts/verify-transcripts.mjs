import {execFileSync,spawnSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,rmSync,symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve,sep} from 'node:path';
import assert from 'node:assert/strict';

const repo=process.cwd(),scratch=mkdtempSync(join(tmpdir(),'svgframe-parity-'));
const work=join(scratch,'cwd'),baseline=join(scratch,'baseline');
const reset=()=>{
  assert.ok(resolve(work).startsWith(resolve(scratch)+sep));
  rmSync(work,{recursive:true,force:true});mkdirSync(work);
  mkdirSync(join(work,'docs'));writeFileSync(join(work,'.hidden'),'fixed\n');
  writeFileSync(join(work,'input.svg'),'<svg width="10" height="10"/>\n');
};
const run=(entry,args,input)=>{
  const result=spawnSync(process.execPath,[entry,...args],{cwd:work,input,encoding:null});
  if(result.error)throw result.error;
  assert.equal(result.status,0,result.stderr?.toString());
  assert.equal(result.stderr.length,0,result.stderr.toString());
  return result.stdout;
};
const record=process.argv.includes('--record');
const report=[];
try{
  mkdirSync(baseline);
  console.log('Building the real final tag in an isolated directory');
  const archive=execFileSync('git',['archive','final'],{cwd:repo});
  execFileSync('tar',['-xf','-','-C',baseline],{input:archive});
  symlinkSync(join(repo,'node_modules'),join(baseline,'node_modules'),process.platform==='win32'?'junction':'dir');
  execFileSync(process.execPath,[join(repo,'node_modules/typescript/bin/tsc'),'-p',join(baseline,'tsconfig.json')],{cwd:baseline});
  const input=readFileSync('doc/transcript/cli-1.txt');
  const emptyConfig=join(scratch,'empty.json');writeFileSync(emptyConfig,'{"plugins":[]}');
  reset();const original=run(join(baseline,'dist/src/index.js'),[],input);
  reset();const disabled=run(join(repo,'dist/src/index.js'),['--no-plugins'],input);
  reset();const empty=run(join(repo,'dist/src/index.js'),['--config',emptyConfig],input);
  assert.deepEqual(disabled,original,'disabled plugins must preserve final');
  assert.deepEqual(empty,original,'empty config must preserve final');
  report.push(`cli-1: final = no-plugins = empty-config (${original.length} bytes)`);
  for(const name of ['cli-1','cli-box','cli-commands','cli-state']){
    const transcript=readFileSync(`doc/transcript/${name}.txt`);
    reset();const a=run(join(repo,'dist/src/index.js'),[],transcript);
    reset();const b=run(join(repo,'dist/src/index.js'),['--config',join(repo,'plugins.config.json')],transcript);
    assert.deepEqual(a,b,`${name}: code/config outputs differ`);
    assert.doesNotMatch(a.toString('utf8'),/^error:/m,`${name}: unexpected command failure`);
    if(record){mkdirSync('doc/transcript/expected',{recursive:true});writeFileSync(`doc/transcript/expected/${name}.stdout`,a);}
    report.push(`${name}: code = config (${a.length} bytes)`);
  }
  if(record)writeFileSync('doc/transcript/verification.txt',report.join('\n')+'\n');
  console.log(report.join('\n'));
}finally{
  assert.ok(resolve(scratch).startsWith(resolve(tmpdir())+sep));
  rmSync(scratch,{recursive:true,force:true});
}
