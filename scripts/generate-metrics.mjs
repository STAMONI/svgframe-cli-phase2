import {execFileSync} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import ts from 'typescript';

const repoRoot=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const [baselineRef='final',currentRef='HEAD']=process.argv.slice(2);
const git=(...args)=>execFileSync('git',args,{cwd:repoRoot,encoding:'utf8',maxBuffer:20*1024*1024});
function classify(file){
  if(file.startsWith('src/host/')||file==='src/index.ts'||file==='src/cli/EditorApplication.ts')return 'host';
  if(file.startsWith('plugins/')||file.startsWith('src/builtins/'))return 'plugins';
  return file.startsWith('src/')?'core':null;
}
function analyze(ref){
  const sha=git('rev-parse','--verify',`${ref}^{commit}`).trim();
  const paths=git('ls-tree','-r','--name-only',sha).split(/\r?\n/).filter(f=>f.endsWith('.ts')&&!f.endsWith('.d.ts')&&classify(f)).sort();
  const summary=Object.fromEntries(['core','host','plugins'].map(c=>[c,{files:0,loc:0,complexity:0}]));
  const files=paths.map(file=>{
    const content=git('show',`${sha}:${file}`),category=classify(file);
    let functions=0,decisions=0;
    const visit=node=>{
      if(ts.isFunctionLike(node)&&node.body)functions++;
      if([ts.SyntaxKind.IfStatement,ts.SyntaxKind.ForStatement,ts.SyntaxKind.ForInStatement,ts.SyntaxKind.ForOfStatement,ts.SyntaxKind.WhileStatement,ts.SyntaxKind.DoStatement,ts.SyntaxKind.CaseClause,ts.SyntaxKind.CatchClause,ts.SyntaxKind.ConditionalExpression].includes(node.kind))decisions++;
      if(ts.isBinaryExpression(node)&&[ts.SyntaxKind.AmpersandAmpersandToken,ts.SyntaxKind.BarBarToken,ts.SyntaxKind.QuestionQuestionToken].includes(node.operatorToken.kind))decisions++;
      ts.forEachChild(node,visit);
    };
    visit(ts.createSourceFile(file,content,ts.ScriptTarget.Latest,true));
    const loc=content.split(/\r?\n/).filter(line=>line.trim()).length,complexity=functions+decisions;
    const responsibility=(content.match(/\/\*\*([\s\S]*?)\*\//)?.[1]??file.split('/').at(-1).replace('.ts','')).replace(/\*/g,'').replace(/\s+/g,' ').trim();
    summary[category].files++;summary[category].loc+=loc;summary[category].complexity+=complexity;
    return {file,category,responsibility,loc,functions,decisions,complexity};
  });
  return {ref,sha,summary,files};
}
const baseline=analyze(baselineRef),current=analyze(currentRef);
const method='TypeScript AST：带函数体的函数/方法个数 + if/循环/case/catch/三元/&&/||/?? 决策节点个数；不统计注释和字符串中的关键词。LOC 为非空物理行（含注释），不混称纯代码行。只统计 CLI 运行 TypeScript，排除测试、依赖、构建产物与 VSCode 扩展。';
const delta=(a,b)=>(b-a>=0?'+':'')+(b-a);
const lines=[`# CLI 重构度量报告：${baseline.ref} → ${current.ref}`,'',`- 基线：\`${baseline.ref}\`（\`${baseline.sha}\`）`,`- 当前：\`${current.ref}\`（\`${current.sha}\`）`,'',method,'',
  '| 类别 | 文件数 | 非空物理行 | AST 复杂度（增量） |','| --- | ---: | ---: | ---: |'];
for(const [category,title] of [['core','内核'],['host','装配处'],['plugins','插件']]){
  const a=baseline.summary[category],b=current.summary[category];
  lines.push(`| ${title} | ${a.files} → ${b.files} | ${a.loc} → ${b.loc} (${delta(a.loc,b.loc)}) | ${a.complexity} → ${b.complexity} (${delta(a.complexity,b.complexity)}) |`);
}
lines.push('','## 文件清单与职责','','| 文件 | 类别 | 职责 | 非空行 | AST 复杂度 |','| --- | --- | --- | ---: | ---: |');
for(const f of current.files)lines.push(`| \`${f.file}\` | ${f.category} | ${f.responsibility.replaceAll('|','/')} | ${f.loc} | ${f.complexity} |`);
lines.push('','复杂度采用上述明确的 AST 口径，以便重现增量；不声称等同于某一第三方工具的逐函数 McCabe 报告。',
  '已有 p2 标签保持不动；标题和 SHA 明确反映本次实际比较对象。后续如仅提交报告，运行源码统计不变。','');
const out=join(repoRoot,'docs/metrics');mkdirSync(out,{recursive:true});
writeFileSync(join(out,'report.md'),lines.join('\n'));
writeFileSync(join(out,'metrics.json'),JSON.stringify({method,baseline,current},null,2)+'\n');
console.log(`Metrics: ${baseline.sha} -> ${current.sha}`);
